# 游玩流畅度改造方案（目标：卡顿≈100× 下降，棋力不降）

> 2026-12-11 ｜ 只做方案，不含代码改动 ｜ 数据来自本机（16 核 / 32GB）实测

## 结论

现在的"不流畅"不是一个问题，而是四个互相独立的来源：

1. **AI 搜索跑在渲染线程上**：一次宏动作搜索 p50 6.5s、最长 9.3s，这期间整个界面是冻住的；
2. **固定停顿是设计出来的**：每步 `max(850ms 节奏, 1300ms 出牌动画)`，一局累计 100–310s 纯干等，和动画有没有播完无关；
3. **整页重渲染 + 每步两次快照 + 每 250ms 全量存档**：`GamePage` 单组件 112KB、`useGameStore()` 整店订阅，日志每次重渲 200 条并逐条高亮；
4. **资源太重**：434 张原画 47.7MB（单张最大 3.16MB）、等宽字体 3.08MB、4.5MB 动图 GIF、34.8MB 单文件（原画 base64 内联）。

方案的主线只有一句：**把"算"从渲染线程搬走，把"等"改成由动画驱动，把"重渲染/大图解码"消掉**。搜索参数一个都不动，所以棋力不变；搜索还能因为吃满多核而变快。

---

## 一、实测现状（brawl 池，生产配置：macro_pimc / respond_rollout / negate_rollout 全开）

| 指标 | 实测 |
|---|---|
| 单局前 150 步的主线程同步占用 | **126.1s**，占墙钟 100% |
| 每步耗时 | p50 2.8ms / p90 3386ms / p99 8483ms / **max 9263ms** |
| 超过 16ms 的步 | 42 / 150（28%） |
| 超过 3s 的步 | **17 次** |
| 宏动作搜索（22 次） | p50 **6531ms** / p90 8052ms / max 9251ms，合计 114.3s = 整局 90% |
| 每局可见节拍（产生新日志的步） | 88 / 109 / 143 / 192 / 204 / 281（6 局） |
| 默认节奏下的固定干等 | 101 / 124 / 160 / 218 / 230 / 314（秒/局） |
| `toClientView` | p50 0.1ms（很便宜，不是瓶颈） |
| `cloneGameState` / `structuredClone` | 0.8ms / 2.3ms，局面 0.08MB |
| 资源 | 原画 434 张 47.7MB、字体 3.08MB、GIF 4.53MB、单文件 34.8MB |

推演节点单价约 **3.6ms/节点**（常规档上限 1800 节点 → 6.5s，与实测吻合），所以"搜索慢"不是克隆、不是 IO，是**规则 AI 本身在每个推演节点上做一次完整候选评估**。

两个附带发现：

- `scripts/check-perf.mjs`（`budget:perf`）跑的是 `--fast`，**明确关闭了搜索**，所以搜索变慢永远不会被 CI 抓到；`docs/design/arch-overview.md` 写的"常规决策约 200ms/步"与实测 6.5s 差了一个数量级，属文档漂移。
- 生产只开三档开关：`macro_pimc`（默认 true）、`respond_rollout`、`negate_rollout`；`play_rollout`、`opponent_expectimax`、`value_prior` 都是关的。

---

## 二、四层瓶颈与对应手段

| 层 | 现象 | 手段 | 影响棋力？ |
|---|---|---|---|
| T1 算 | 单次搜索 6.5s 冻结界面 | 引擎搬进 Worker；样本并行 | 否（预算不变、按索引归并） |
| T2 等 | 每步 850ms 起，封顶 1300ms | 动画完成即推进 + 可跳过 + 快进档 | 否 |
| T3 渲染 | 每次 store 变更整页重建 | 选择器分片 + memo + 日志虚拟化 | 否 |
| T4 资源 | 3MB 单图解码、34.8MB 解析 | WebP + 预解码 + 单文件瘦身 | 否 |

T1 与 T2 是"卡"的主因，占一局里不可玩时间的 90% 以上；T3/T4 决定"顺不顺、糊不糊"。

---

## 三、方案（按实施顺序，每期都能独立上线/回滚）

### P0 先立度量（1 天）

没有度量就没有"100×"，现在连回归都看不见。

- `scripts/check-smooth.mjs`：Node 侧跑 1 局全搜索自对弈，输出每步 p50/p95/max、搜索次数与耗时、克隆次数、`toClientView` 体积；阈值写进脚本，超了 CI 红。
- 浏览器侧 `src/perf/longtask.ts`：`PerformanceObserver('longtask')` + rAF 采样，对局结束把"长任务次数 / 最长冻结 / 掉帧率 / 每局引擎占用"写进一条 `console.info` 和本地 `sgsoffline.perf.*`。
- 开发 HUD（F3 切换）：FPS、长任务、worker 队列深度、上一决策引擎 ms。
- 修 `budget:perf` 的盲区：保留 fast 基线，新增 `budget:smooth` 把**全搜索**也纳入。

### P1 引擎搬进 Worker（3–4 天，核心）

目标：渲染线程上不再有超过 16ms 的引擎工作。

- 抽出 `engine/session.ts`：纯引擎会话（`createSession` / `applyIntent` / `advanceUntilHuman` / `viewOf`），**不 import store、不碰 localStorage**。现有 `local-dispatch` 里"操作坞回调 + 节奏 + store 推送 + 存档"四件事拆开，引擎那部分原地搬。
- 新增 `worker/match.worker.ts`：持有 `GameState`，串行处理 intent，跑 `runSteps` 等价的推进循环，向主线程发 `{view, logDelta, fx, thinking, done}`。
- `local-dispatch` 退化为桥：`postMessage(intent)`，收到视图后 `setGameState`；人类操作在主线程先用 `legal-actions` 做乐观校验（已有该模块，只读视图），最终以 Worker 为准。
- 主线程顺带卸掉：`captureSnapshot`（每决策两次）、`recordDecision`、存档序列化。这些现在都在渲染线程上，P1 后天然被隔离。
- 兼容项：左右手对弈双视图（Worker 发两份 view）、爬塔 `BattleSession`（仍在 Worker 内驱动）、断点续局（Worker 回传 state，主线程每 5s 或回合结束落盘）、`beforeunload` 保存（主线程请求 Worker 快照 + 给 500ms 宽限，或退回"最近一次自动存档"）。
- 为什么不做时间切片（每 N 个节点 `await` 让出）：会让搜索变慢、且"让出时机"进入决策路径，等价于墙钟预算，**不确定**。直接排除。

验收：`npm run check:selfplay` 的 `hashAgg` 与改动前**逐位一致**；`check:regression` 全绿；浏览器长任务 = 0。

### P2 样本并行（2–3 天）

同一份预算，用多核把 6.5s 摊到 1s 以内，决策不变。

- `local-ai.sampleMedian` 的每个样本种子是 `(seedBase + i * 0x85ebca6b) >>> 0`，样本之间**互不依赖**；`ai-sim` 每个 rollout 前后 `getRandomCursor/setRandomCursor` 也已配对。这是天然可并行结构。
- Worker 池：`min(8, hardwareConcurrency - 2)`；按 `(rep, sampleIndex)` 切片下发，回收后**按索引顺序**归并再取中位数（排序稳定性必须与串行一致）。
- 关键决策档（`complex`，3840 节点）收益最大：10s → ~1.2s。
- 若某机器只有 2 核，退化为串行，行为与现在完全一致（同一条归并路径）。

验收：`hashAgg` 不变；`npm run check:swing`（成对 A/B，3 种子）胜率不退化；`budget:smooth` 的 p50 下降 ≥4×。

### P3 节拍改成动画驱动（2 天，可与 P1 并行）

现在 `FX_HOLD`（`use:1300 / skill:1150 / respond:900 / damage:700 / death:1500`）是**写死的等待**，跟动画实际进度无关；日志型节拍还要再等 850ms。

- `FxLayer` / `fx/timeline.ts` 已有动画时长，暴露 `beatEnd(seq)` 信号；推进条件改为 `动画完成 || 硬上限`，硬上限按动画时长 ×1.15 取。
- 出牌主节拍压到 **~250ms**（飞牌 + 命中定格），伤害/阵亡各自 180–400ms。
- 纯文本节拍（摸牌、阶段切换、技能结算文字）合并成 120ms 一档，不再逐条等。
- 交互：空格/点击"下一步"立刻跳过当前节拍；档位从"正常/快速/瞬时"改成"正常(动画)/2×/4×/瞬时"，`getSettings().pace` 语义保持兼容。
- 保留"慢放"档给第一次玩的人看特效。

收益：固定干等 100–310s/局 → ~40–60s/局，且这段时间画面上一直在动，不再是"黑屏等"。

### P4 渲染开销（3 天）

- `GamePage` 的 `useGameStore()` 整店订阅拆成按字段的 `useShallow` 选择器；只有手牌/选中集变化的组件才重建。
- `GeneralPanel` / `PlayingCard` / 日志条目包 `React.memo`，props 用稳定引用（`NO_CARD_IDS` 这类已有常量继续复用）。
- 日志：只渲染视口内约 30 条（虚拟化或 `content-visibility:auto`）；`highlightLogText` 结果按文本做小 LRU 缓存（一局 500 条文本会命中大量重复）。
- 布局读取（`centerIn` / `getBoundingClientRect` 共 ~20 处）收敛到"动画开始前一次测量"，动画期间只写 `transform/opacity`，避免读写交错触发强制重排。
- 长列表与浮层加 `contain: layout paint`；`backdrop-filter` 只在小的固定浮层上用，大面板改半透明底色。
- 非交互更新（日志、旁观视图）用 `startTransition`，让点击/悬停保持同步优先级。

### P5 资源与启动（2 天）

- 原画转 WebP（长边 768，q80）：47.7MB → 约 6–8MB；`decoding="async"` + 选将页 `img.decode()` 预热本方 3–6 张。
- 单文件版：内联体积 34.8MB → 约 10MB，解析/首帧显著变快；单文件、双击即开这条硬约束不变。
- 4.5MB `speedline.gif` 换 canvas/CSS（`canvas-fx` 已有粒子系统）；字体按"只保留实际用到的字 + 常用字"再子集化。
- 路由级 code-split：大厅先出，对战页按需加载（首屏可交互目标 < 1.2s）。
- 逐帧特效 PNG（`effect-clips`）在选将阶段后台预热，避免第一次出某种牌时 14–24 张图同时解码造成的顿一下。

---

## 四、"不牺牲电脑水平"的硬约束

1. **搜索参数一行不改**：`MACRO_BUDGETS`、`DECISION_NODE_CAP`（1800/3840）、`EXPECTIMAX_BRANCHES`、`RESPOND_SEARCH_SAMPLES`、`ai-config.ts` 全部原值。P1–P4 只动"在哪里算、什么时候推进、怎么画"。
2. **确定性闸门**：`npm run check:selfplay:fast` 与全搜索 `check:selfplay` 的 `hashAgg` 必须与改造前逐位相同；不同即回滚。并行归并必须按索引顺序，不能靠完成顺序。
3. **回归闸门**：`npm run check` / `check:regression` / `check:audit` 全绿；改动涉及决策路径时补 `check:swing` 成对 A/B（默认乱斗池、3 种子 6 局）。
4. **允许变强的口子**：并行后如果墙钟还有富余，可选开 `critical` 档更频繁（多算），但必须单独一期、单独 A/B，胜率提升才保留；不与本次改造混在一起。

---

## 五、验收指标（"100×"的口径）

"100 倍"指的是**不可玩时间**（界面冻结 + 无意义干等），不是把搜索算力除以 100。

| 指标 | 现状 | 目标 | 归属 |
|---|---|---|---|
| 主线程长任务（>50ms）/局 | 25+ 次 | **0** | P1 |
| 单次最长冻结 | 9.3s | <50ms | P1 |
| 点击 → 可见反馈 p95 | 1–9s（等 AI 算完） | <80ms | P1 |
| 单次决策实际耗时 p50 | 6531ms | <1000ms | P2 |
| 冻结 + 干等时长/局 | 约 300s（搜索 280s + 干等 190s，取并集口径） | **~3s**（100×） | P1+P3 |
| 每步节拍 | 850–1300ms | 250ms（可跳过） | P3 |
| AI 回合帧时间 p95 | >100ms | <16.7ms | P3+P4 |
| 整局墙钟 | 约 8 分钟 | 约 1.5–2 分钟（3–5×） | 合计 |
| 首屏可交互 | 单文件 34.8MB 解析 | <1.2s | P5 |
| 同种子决策一致性 | — | `hashAgg` 逐位相同 | 全期 |

---

## 六、工期与里程碑

| 期 | 工期 | 交付判据 |
|---|---|---|
| P0 度量 | 1d | `budget:smooth` 能跑出上面那张表 |
| P1 Worker | 3–4d | 长任务 0，`hashAgg` 不变 |
| P2 并行搜索 | 2–3d | 决策 p50 <1s，`hashAgg` 不变 |
| P3 节拍 | 2d | 每步 250ms，干等 <60s/局 |
| P4 渲染 | 3d | AI 回合帧时间 p95 <16.7ms |
| P5 资源 | 2d | 首屏 <1.2s，单文件 <12MB |

P3 与 P1 无依赖，可并行；P2 依赖 P1 的 Worker 池；P5 随时可插。

---

## 七、风险与对策

- **Worker 与 UI 双份状态**：以 Worker 为唯一权威，主线程只保留"最近视图 + 乐观选中"，任何冲突以 Worker 回包为准。
- **localStorage 不能进 Worker**：日志/存档/设置改为主线程落盘；存档从"每 250ms 全量 stringify"改成"回合结束 + 5s 节流 + 页面隐藏时"（当前这一项本身就是每局数百次 1–3MB 的同步写）。
- **暂停/切后台**：Worker 收到 `visibilitychange` 后停止推进，避免后台烧 CPU。
- **内存**：每个 Worker 一份引擎实例（模块 + 武将表），8 个约 300–500MB；池大小按 `hardwareConcurrency` 与内存上限自适应，最小退化到 1。
- **动画驱动后"看不清"**：保留慢放档；每步仍保证"落点定格"至少 120ms；日志可按条点开复盘。
- **单文件仍是硬约束**：只换编码与压缩，不改"双击 html 即玩"的结构。

---

## 八、被否决的方案（省得以后再讨论）

| 方案 | 否决理由 |
|---|---|
| 降节点上限 / 关键档改小 / 关掉部分搜索 | 直接牺牲棋力，与需求冲突 |
| 搜索里定期 `await` 让出主线程 | 慢，且让出时机进入决策路径 → 不确定、难复现 |
| 整体迁到 WebAssembly | 瓶颈是对象模型与候选评估，不是算术；移植成本极高、收益不可测 |
| 只用 `requestIdleCallback` 拆帧 | 交互期间根本借不到空闲帧，等于没改 |

---

## 九、P0 实施记录（2026-12-11 已落地）

度量先行的部分已经完成，引擎与渲染逻辑**一行未改**：

| 类型 | 文件 | 作用 |
|---|---|---|
| 基准 | `client/checks/engine/_smooth-bench.ts` | 生产配置（搜索全开）跑一局自对弈，逐步骤计时，末行输出 `SMOOTH {json}` 契约 |
| 门禁 | `client/scripts/check-smooth.mjs` | `npm run budget:smooth`：慢步 p50 ≤ 15s、单次最长 ≤ 30s、超 1s 的步数 ≤ 步数×0.42，并打印与上次基线的差值 |
| 引擎计量 | `client/src/perf/engine-metrics.ts` | 单步同步耗时、搜索次数/耗时累计（只记账） |
| 浏览器观测 | `client/src/perf/longtask.ts` | 长任务（>50ms）、帧间隔 p50/p95、掉帧数，对局结束打一条 `[perf:match]` |
| 现场浮层 | `client/src/perf/PerfHud.tsx` + `perf-hud.css` | F3 开关；挂在 `main.tsx`，不侵入 `GamePage` |
| 接线 | `src/main.tsx`、`src/engine/local-dispatch.ts` | 启动装观测；每步计时、每次搜索计数；开局清零、结束汇总 |

首次基线（60 步，seed=1000）：墙钟 53.7s，其中同步占用 53.7s（100%）；慢步 13 次，
慢步 p50 3747ms、最长 8309ms；搜索 12 次合计 49.4s（p50 1520ms、max 8303ms）。
写入 `client/.batch/smooth-baseline.json`，后续每跑一次自动对比。

已知不入门禁：浏览器侧数字要靠实际对局看（F3 或结算时的 `[perf:match]` 一行），
CI 只跑 Node 侧基准——这条边界写在这里，免得以后误以为 CI 覆盖了渲染。

下一步：P1 把引擎搬进 Worker，验收判据是「长任务 0 次」+ 全搜索 `hashAgg` 逐位不变。

## 十、P1-1 实施记录（2026-12-11 已落地：引擎推进抽成纯函数）

把「推进到下一个需要人看的局面」这段逻辑从 `local-dispatch` 里抽出来，成为不依赖 store / DOM 的纯引擎函数。
这是 Worker 化的前置条件——原逻辑和 zustand、日志、AI 录制揉在一起，搬不动。

| 类型 | 文件 | 内容 |
|---|---|---|
| 引擎 | `client/src/engine/advance.ts`（新增） | `advanceOnce(state, ctx)`：把 `stepOnce` 整段搬来（自动执行待办、停滞续接、无懈窗口与超时、AI 出牌、AI 响应）；`advanceUntilVisible(state, opts)`：连推进到需要展示的一步，返回 `{advanced, visible, fx, over, steps}`；`stateSignature()` 给"局面有没有变"用；`resetAdvanceState()` 清模块级暂存 |
| 引擎 | `client/src/engine/session-context.ts`（新增） | `SessionContext` = 随机种子/游标 + 明牌记忆 + 牌堆顶 + 翦灭暂存色 + 对手弃牌/不出事件 + 示教表；`exportSessionContext` / `importSessionContext` / `sameSessionContext` |
| 派发 | `client/src/engine/local-dispatch.ts` | `stepOnce` 改为薄封装，只保留三处副作用接线：`captureSnapshot`、`recordAiDecision`、`recordMatchAction`；删除重复实现、`snapshot()`、`noteStalledPending`、`pendingKey` 等死代码 |
| 检查 | `client/checks/engine/_advance-check.ts`（新增，入 `checks-manifest.json`） | ① `advanceOnce` 能承担 AI 座位的推进（人类座位由 `runSelfPlayStep` 代打，跑满一局）；② 同种子整局**每一步**都过一遍 `structuredClone` + 上下文导出/导入边界，终局哈希与直连一致 |

`session-context` 为什么必要：`GameState` 装不下 AI 的全部依赖。明牌记忆、翦灭暂存色是挂在 `state` 对象上的
WeakMap，`structuredClone` 一定丢；游标丢了就是随机序列错位；示教表是进程级全局。任何一项漏带，
AI 会"忘牌"，决策随之改变——**棋力被悄悄削弱且看不出来**，所以这一包必须显式过边界。

等价性验证（本机）：`seed=1000`、`seed=1001` 两局，直连与"每步往返"终局哈希逐位相同
（`npm run check -- advance`，6.6s）。另有同批快速自对弈 `check:selfplay:fast` 20 局通过、
逐局哈希与 P0 记录一致（`seed=1000..1005` 全部对齐），`tsc --noEmit` 除 7 条既有错误外干净。

诚实边界：**本步没有把 AI 搬进 Worker**，主线程仍然同步跑搜索。这一步的价值是把"搬"变成纯搬运，
并且已经用检查锁住"搬运不改变行为"。下一步 P1-2 的接口清单（本次已探明，直接照做）：

1. `recordAiDecision` 目前从模块级 `takePlayTrace/takeSkillTrace/takeDraftTraces` 取轨迹——Worker 里产生的轨迹
   要随消息返回，需要先把这段拆成纯函数 `buildDecisionRecords(state, snapshot, logFrom)`；
2. `captureSnapshot` 的产物是普通数据，可跨线程；`recordDecision/recordMatchAction` 只保留在主线程；
3. Worker 入口 `match-worker.ts`：`onmessage` → `importSessionContext` → `advanceUntilVisible` →
   `postMessage({state, context, records, steps})`；主线程 `Object.assign` 回原对象后
   `importSessionContext`，再逐条落 `recordDecision`（顺序与本地一致）；
4. 双路径 + 回退开关：`navigator.hardwareConcurrency` 或 Worker 创建失败时走原同步路径，
   回退时打一条日志，避免"某台机器上 AI 变慢/变弱"没人发现。

## 十一、P1-2 实施记录（2026-12-11 已落地：AI 那一步搬进 Worker）

只搬**一步**，不搬整个推进循环。循环里夹着主线程专属的活儿——终局判定、爬塔的每步钩子、
出牌停顿与 `reveal`、断点续局存档——这些留在原地；循环里唯一会卡住几秒的调用（AI 搜索）挪出去就够了。

| 类型 | 文件 | 内容 |
|---|---|---|
| Worker | `src/engine/match-worker.ts`（新增） | `handleStepRequest`：导入上下文 → `advanceOnce` → 回传局面/上下文/决策记录/动作日志起点。纯函数，监听器只是薄壳，Node 里可直接调 |
| 主线程 | `src/engine/worker-client.ts`（新增） | 懒创建 `?worker&inline`、按 token 配对、失败即标记不可用并回退；首个成功步打一行 `[engine-worker]` |
| 记录 | `src/engine/decision-records.ts`（新增） | 轨迹整理从 `recordAiDecision` 抽成纯函数，本地与 Worker 共用，格式不会各漂 |
| 派发 | `src/engine/local-dispatch.ts` | `runSteps` 改 `async`：AI 那一步 `await` Worker，回来后 `Object.assign` + `importSessionContext`，**先落决策、再落动作**；节奏令牌变了就丢弃结果重跑；新增 `kickSteps` 统一兜住异步链异常；换局放开 `workerBusy` |
| 类型 | `src/vite-env.d.ts`（新增） | 只声明 `*?worker&inline`，不引 `vite/client`（会把全局类型环境换掉，牵出一条无关的既有报错） |

一个必须记住的坑：`beforeAiAct` 的返回值就是 `afterAiAct` 的 `token`。
我在 Worker 里先写成块语句 `() => { snapshot = captureSnapshot(state) }`，返回 `undefined`，
于是 `token` 恒为假、**决策记录全丢、对局照常跑完**——查出来靠的是新检查里"Worker 侧产生了决策记录"那一项，
而不是任何报错。这类"记录静默丢失"以后就由这条断言兜住。

验证（本机）：

- `npm run check -- advance` 全绿：`advanceOnce` 独立推进、seed=1000/1001 整局跨线程往返哈希一致、
  Worker 侧连续推进 ≥10 次、产生的决策记录可再序列化、往返后局面哈希不变（6~7s）
- `npm run check -- _checks-ai` 三片通过（49s）；`tsc --noEmit` 仍只有那 7 条既有错误
- `npm run check`（全量）**被 `_ai-experiments-check.ts` 拦住**：`peach_keep_team` 是未提交改动里新增的实验开关，
  还没 A/B 证据也没进待删清单——与本批次无关，属于工作区既存失败；它拦在前面，后面 130 片本轮没跑

代价与未验部分：

- 单文件版 42.25MB → **44.69MB**（主 JS 3.35→5.9MB，gzip 913KB→1579KB）：内联 Worker 等于多带一份引擎。
  要压回去只能改成 `dist/` 分文件部署，单文件版无法两全。
- **浏览器侧尚未验证**：`file://` 下内联 Worker 能否实例化、长任务是否真归零、帧间隔是否平稳。
  唯一可靠的判定是实打一局看 F3，控制台出现 `[engine-worker] 首步在 Worker 完成` 才算线程真的起来了。
  没看到这行就是回退到同步路径，体验与 P1 之前一致（但有 warn 日志，不会静默）。

## 十二、P3 实施记录（2026-12-11 已落地：节拍由动画驱动）

原来每出现一条新日志就固定干等一档（出牌 1300ms、技能 1150ms、伤害 700ms、阵亡 1500ms，再与 850ms 的
节拍取大）。P0 探针实测一局要空等 101–314 秒，动画早就播完了还在等。现在改成问浏览器：动画播完了吗？

| 类型 | 文件 | 内容 |
|---|---|---|
| 静默检测 | `src/fx/fx-idle.ts`（新增） | `noteFxStart/End` 计数 + `document.getAnimations()` 里 running 的 CSS 动画；`waitFxIdle(quietMs, maxMs)` 用 rAF 轮询到"没有在跑的动画且静默 quietMs" |
| 埋点 | `src/fx/track.ts` | `play()`（WAAPI）与 `wait()` 进出各记一笔，纯 CSS 动效靠 `getAnimations()` 兜住 |
| 派发 | `src/engine/local-dispatch.ts` | `scheduleNextStep(state, token, cap)`：先停 `paceMs`，再等动画静默（最多到 `cap`）；`cap` 仍是原来那档 `FX_HOLD`，所以最坏情况与改动前完全一致 |
| 节拍 | `src/engine/settings.ts`、`GamePage.tsx` | 下限 850/320 → **300/160**；节奏按钮改用常量判断，不再写死 500/700/320 |

为什么敢把下限压到 300ms：**动画本身成了节拍**。原来 850ms 是在"不知道动画多长"时给玩家留的余量，
现在动画播完才走，余量由 `FX_QUIET`（180ms 静默窗口）保证，慢的动画也不会被截断。
两个动画之间的空隙也不会被误判为"播完了"——要求静默 180ms 才算 idle。

风险与兜底：`FX_HOLD` 全部保留为**上限**，动画卡住/未注册（例如纯 canvas 的帧特效）最多等到原来那一档，
不会把对局拖住；`stopPacing()` 推进令牌，残留的等待链在 `runSteps` 入口即作废。

估算（不是实测）：原来每步 `max(850, FX_HOLD)`，出牌类约 1300ms；现在约 `max(300, 动画时长+180)`，
若动画 500–700ms 则约 700–900ms，出牌类大约省一半，配合 P1 的"不冻结"才是完整体感。
真实的每步耗时与长任务次数只能实打一局看 F3，本条留待验证后再补数字。

## 十三、P4 实施记录（2026-12-11 已落地：渲染侧，先量后改）

方案 §二 把「整页重渲 + 每次渲 200 条日志 + 每 250ms 全量 JSON 存档 + 每决策两次快照」列成一层瓶颈。
先按 P0 的规矩量一遍，其中三项**被证伪**（局面约 120 步、64 条日志、49.5KB）：

| 动作 | 单次耗时 |
|---|---|
| `JSON.stringify(state)`（续局存档） | 0.508ms |
| `toClientView`（推给界面） | 0.093ms |
| `captureSnapshot`（决策快照，一次决策两次） | 0.052ms |

也就是说这三项加起来还不到 1ms/步，**不是瓶颈，本次不动**。真正花时间的是 React 渲染本身，于是只改渲染：

| 类型 | 文件 | 内容 |
|---|---|---|
| 订阅 | `src/pages/GamePage.tsx` | `useGameStore()` 整店订阅 → 11 个逐字段 selector。原来选牌/报错/观战标记任何一处变化都会把整个对局页重渲 |
| 日志行 | `src/pages/game/log-row.tsx`（新增） | 抽成 `memo(LogRow)`：追加日志时旧行 props 未变，React 直接跳过，只有新进来的一两行要重算文本高亮（正则切分很贵）。点击回调经 `useRef` + `useCallback([])` 固定引用，否则 `memo` 每次都会被新函数戳穿 |
| 日志条数 | `GamePage.tsx` | `LOG_RECENT_LIMIT` 200 → **80**（展开按钮仍可看全量） |
| 观测 | `src/perf/render-count.ts`（新增）、`PerfHud` | 统计对局页提交渲染次数与最长间隔，F3 多一行「重渲 N 次 / 最长间隔 Xms」 |

顺手修掉一条**我自己在 P0 留下的**违规：`perf/perf-hud.css` 写了裸 `font-size: 12px`，
被 `_design-token-check` 判为越界（字号只允许走 `--text-12` 等字号阶）。已改为 `var(--text-12)`。

验证：`tsc --noEmit` 仍只有 7 条既有错误；`_design-token-check`、`_selectors-check` 通过；
`SGSOffline.html` 重建 44.69MB。

**没做到的**：没有浏览器剖析器，无法给出"改前/改后每帧渲染耗时"的对比数字。
能提供的是可观测性——F3 里现在有「重渲次数 / 最长间隔」，配合日志行数上限，
下一次实打一局就能判断日志列表还要不要做增量渲染（真正的虚拟列表）。
`checks/repo/_images-check.ts` 有 2 项失败（原画映射指向的文件缺失、原画目录混入非 webp），
属于资源与工作区既存问题，与本批次无关。

## 十四、P2 结论（2026-12-11：**没有落地，被架构挡住**）

方案里 P2 的设想是「把宏动作的多次采样拆到多个 Worker 并行，用固定种子保证结果逐位一致」。
查完代码后这条路在当前架构下走不通，原因不是工作量，而是**同步/异步的边界**：

- 采样确实是独立的：`sampleMedian` 每个样本的种子是 `(seedBase + sample * 0x85ebca6b) >>> 0`，
  样本之间不共享状态，`ai-sim` 每次 rollout 前后成对保存/恢复随机游标。并行本身是安全的。
- 但整条决策链是**同步函数**：`advanceOnce → aiAct → rolloutRespond → sampleMedian`。
  要把样本发到别的线程再把结果取回来，要么把这条链全部改成 `async`（波及引擎所有调用点，
  等于重写决策层），要么同步阻塞等结果。
- 同步阻塞只能靠 `SharedArrayBuffer` + `Atomics.wait`，而 SAB 需要跨源隔离（COOP/COEP 响应头）。
  本项目的交付形态是**双击即玩的单文件 `file://` html**，拿不到这两个头，SAB 不可用。

所以 P2 的可行路径只有两条，都需要先拍板，不是本批次能顺手做完的：

1. 把决策链异步化（`aiAct` 及以下全部返回 Promise）。收益是搜索时间除以核数（4 核约 4×），
   代价是引擎 API 变成异步、`check` 里所有同步调用点都要改，回归面极大。
2. 保持单线程，接受"AI 长考 2–6 秒但界面不卡"（P1 已达成）。长考时间本身不再影响可玩性。

结论：**不动**。P1 已经把"长考期间界面冻结"消掉了，P2 只能缩短等待，收益排在 P1/P3/P4 之后。

## 十五、P5 实施记录（2026-12-11：测量后发现"瘦身空间没那么多"）

先量单文件产物到底被什么占着（`SGSOffline.html` 44.01MB 字符）：

| 组成 | 体积 | 占比 |
|---|---|---|
| 内联原画（423 张 data URI） | **34.6MB** | **78.5%** |
| JS（含内联 Worker 2.5MB） | 5.9MB | 13% |
| CSS | 0.16MB | 0.4% |
| 其余（音频清单等） | 约 3MB | 6% |

两个发现：

1. **字体这条我当时判断错了，现已纠正。** 我一开始按"项目里没有 `@font-face`"下的结论，
   实际 `src/index.css:7` 一直有一个 `@font-face`，只是它指向的是 3.08MB 的全量
   `ma-shan-zheng-subset.woff2`——所以书法标题本来就生效，只是每次都要下载 3.08MB。
   （错在 grep：`-SimpleMatch` 把 `@font-face|ma-shan` 当成一整个字面量去搜，必然搜不到。）
   本次把**只含界面实际用到 2235 个字**的子集（原字体 6879 字，缺失 0 字，逐字校验过）
   0.90MB 接到这个 `@font-face` 上，体积降到 1/3.4，标题与按钮共用。
2. **原画已经不算肥。** 单张 26–92KB、分辨率多在 376×532 ~ 815×1080。拿 5 张做降采样试点
   （512px 宽、webp q82）：275KB → 169KB，只省 ~40%，还要牺牲清晰度。
   也就是说 34.6MB 最多压到 ~20MB，html 44.7MB → ~30MB，换不来数量级变化。

已落地：`src/pages/GeneralPickPage.tsx` 的 4 处原画 `<img>` 补 `loading="lazy" decoding="async"`
（`GeneralPicker`、`ModePickPage` 本来就有）。这只是延后解码，不影响体积。

结论与建议：单文件 html 的 78.5% 是原画，**要么不内联原画**（改用 `dist/` 目录分发，
html 约 9MB，代价是"双击即玩"变成"整个文件夹一起拷"），**要么接受 44MB**。
降采样是性价比最低的一条，除非你要把 html 塞进邮件或聊天工具，否则不建议动原画。
`_images-check` 报的"原画映射指向的文件缺失""原画目录混入非 webp"两项仍待处理（属于数据侧，未动）。

### 十五·补：jpg 转 webp + 分包构建（2026-12-11 当天追加）

按"不追求单文件"的口径重新做了一遍：

**11 张 `.jpg` 原画转 webp**（映射本来早就指向 `.webp`，只是文件没生成，属于断了 11 条原画）。
分辨率全部保持原样，只换编码（webp q85、method 6），逐张校验尺寸一致：

| 文件 | 原 | 现 |
|---|---|---|
| caoren | 3237KB | 246KB |
| jianggan_sp | 2296KB | 332KB |
| mifang | 2890KB | 330KB |
| zhaoyun | 3229KB | 242KB |
| zhugeliang_sp | 1456KB | 392KB |
| 其余 6 张 | 约 9MB | 约 0.8MB |
| **合计** | **21.8MB** | **2.34MB（省 89%）** |

原图备份在 `client/.batch/art-orig/`（21.8MB，可删）。原画目录 47.7MB → **28.3MB**，
`_images-check` 从 2 项失败变成**全部通过**（434 条映射、434 个文件、全是 webp）。

**分包构建**：`npm run build:pack`（= `build-standalone.mjs --no-inline-art`）。
不内联原画，改成复制 `generals/` 到产物旁 + 代码里的 `/generals/` 改相对路径（和既有的 `image/` 处理同一套办法）。

| 产物 | 体积 |
|---|---|
| `SGSOffline.html` | **10.13MB**（原 44.69MB，内联图片 0 张） |
| `generals/` | 28MB / 434 张 |
| `image/` | 68MB / 2422 张 |
| `audio/` | 376MB / 8706 个 |

校验：html 里 434 条原画引用**全部**能在同级目录找到（0 缺失），路径已改成相对，
双击即可运行，不再需要服务器。`build:standalone`（全内联）保留不动，需要单个文件分发时仍可用。

### 十五·补二：书法体接进按钮 + 产物挪进 `pack/`

**字体**：把 0.90MB 的 2235 字子集装成 `public/fonts/ma-shan-zheng-ui.woff2`，
`src/index.css` 的 `@font-face` 改指向它（3.08MB 的全量文件不再被任何声明引用，留在原地没删）。

新增 token `--font-action: var(--font-display)`，落在 `.action-btns.action-dock .btn`
与 `.game-center.ask-overlay .btn` 这同一条规则上（`GamePage.css` 第 2282 行附近）：
出牌 / 结束出牌 / 确认 / 取消 / 放弃这一排按钮从此是书法体。
同处把字号从 `--text-14` 抬到 `--text-16`——书法体字面窄、笔画细，同字号视觉上轻一档。
不想要这个字号改动的话，删掉 `/ * 书法体… * /` 注释下面那两行 `font-family` / `font-size` 即回到原样。

**`pack/` 目录**：`build-standalone.mjs` 的 `outDir` 由仓库根改为 `pack/`，
html 与 `generals/ image/ audio/ fonts/` 全在包里，路径仍是相对的，双击 `pack/SGSOffline.html` 即可。

- 字体在分包模式下**不内联**（`INLINE_FONT = INLINE_ART`），只复制 CSS 真正引用的那几个字体文件，
  于是上一步那个 3MB 死文件不会再被搬进产物。
- `.gitignore` 加 `/pack/` 与 `/generals/`（约 480MB 的产物不该入库）。
- 仓库根旧产物（`SGSOffline.html` 10.13MB、`generals/`、`audio/`）已删；根目录 `image/` 是你原先就有的素材目录，没动。

| 产物 | 体积 |
|---|---|
| `pack/SGSOffline.html` | **6.02MB**（内联图片 0 张、内联字体 0 个） |
| `pack/fonts/` | 0.90MB / 1 个 |
| `pack/generals/` | 28MB / 434 张 |
| `pack/image/` | 68MB / 2422 张 |
| `pack/audio/` | 376MB / 8706 个 |

html 从 10.13MB 再降到 6.02MB，是因为上一版把 3.98MB 字体 base64 内联进去了
（约 5.3MB 文本），现在字体外置。校验：字体引用 1 条命中、原画 434 条 0 缺失、图像 66 条 0 缺失。

**没有做视觉验证**：按钮最终长什么样、书法体在 16px 下是否够清楚，只有开一局看到实物才算数。
这一条和之前 P3/P4 的浏览器端验证一样，仍然挂着。


