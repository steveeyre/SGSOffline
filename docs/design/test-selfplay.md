# 自对弈验证

> 口径（2026-12-06 核对）：文中出现的池规模都是**当时**的快照，规模以 `BRAWL_POOL_IDS` / 生成脚本输出为准，不写死。样本量、胜率是历史实测数值，不要按新池规模重算；需要新数据时用 `selfplay:pair:calib` 或 `check:swing` 重跑。

三层验证，从“行为有没有变”到“变好还是变坏”：

1. **固定种子回归**：同一批种子跑同一批局面，比较胜负、选将、首个出牌与失误分类。
2. **自对弈胜率**：按模式统计；斗地主必须分开统计地主胜率与农民胜率。
3. **失误分类**：只统计规则上明显错误的动作，用错误率下降衡量进展。

## 固定种子回归

```bash
cd client
node scripts/run-engine-checks.mjs checks/engine/_regression.ts            # 打印当前结果
node scripts/run-engine-checks.mjs checks/engine/_regression.ts --write    # 写入基线
node scripts/run-engine-checks.mjs checks/engine/_regression.ts --check    # 与基线对比
```

基线文件：`client/scripts/baselines/selfplay.json`。

当前覆盖：

| id | 模式 | 种子 | 关注点 |
| --- | --- | --- | --- |
| `3v3-warm` | 统率三军 | 1000 | 暖方先手、选将分支 |
| `3v3-cool` | 统率三军 | 1001 | 冷方先手、冷四连 |
| `pair-warm` | 欢乐成双 | 7000 | 暖方集火 |
| `pair-cool` | 欢乐成双 | 7001 | 冷方集火 |
| `ddz-landlord` | 斗地主 | 8000 | 地主首回合压制 |
| `ddz-farmers` | 斗地主 | 8000 | 农民协同 |

对比项：胜方、选将结果、首个出牌的 `key` 与目标、三类失误计数。`steps` 不参与对比，避免长局波动误报。

更新基线的时机：

- 有意改变 AI 目标或选将逻辑，且新结果符合预期；
- 规则改动导致同一个种子必然走出不同局面，旧基线已失效。

不要为了让 `--check` 变绿而直接覆盖基线；先看差异是否在预期方向。

## 自对弈胜率

```bash
cd client
npm run check:selfplay        # 统率三军，20 局
npm run check:selfplay-pair   # 欢乐成双，20 局
npm run check:selfplay-ddz    # 斗地主，地主/农民各 20 局
```

斗地主是不对称模式：地主多 1 点体力上限、多摸牌、有飞扬/跋扈。总体胜率 50% 可能同时意味着“地主偏弱、农民偏强”，所以脚本按 `landlord` / `farmers` 两组分别输出胜率与失败局数。

### 新 AI vs 旧 AI

严格 A/B 用两个 worktree，跑同一批种子：

```bash
git worktree add .rebon/worktrees/ai-baseline <baseline-commit>
cd .rebon/worktrees/ai-baseline/client
npm ci
npm run check:selfplay
npm run check:selfplay-pair
npm run check:selfplay-ddz
```

当前工作区跑同样命令，对比三组数字。斗地主必须分别看地主/农民两行，不要只比较总数。

只改一处评分或补丁时，也可以用 `ai-variant.ts` 的 patch 做同代码 A/B，避免跨版本环境差异；但跨版本对比仍以 worktree 为准。

## 竞技场（强度尺）

判断「改了之后是不是更强」只有一条口径：同种子、对调座位的成对胜率。`--arena` 就是这条口径的固定入口，
和 `--swing` 是同一套机器（同一补丁轮流套在暖/冷方），差别只在默认值与输出：

```bash
cd client
npm run arena:calibrate                        # 空补丁对称性校验：30 种子 / 60 局
npm run arena -- --games=100 --patch=p.json --label=p4-belief
npm run arena:parallel -- --games=400 --jobs=4 --patch=p.json --out=.batch/arena --label=p4-belief --hypothesis="预期更强：…"
```

- `--arena` 自动等价于 `--fast`（`macro_pimc` / `play_rollout` / `value_prior` / `respond_rollout` /
  `negate_rollout` 全关），默认 30 种子；不给 `--games` 时不改默认值的场景只能用 `--swing`。
- 测速参考：`--fast` 约 1–3 秒/局（20 局约 50 秒），完整搜索单局数十秒到数分钟。**百局级判定只能跑在 `--fast` 上**；
  搜索类改动必须另开小样本专项，不要拿 `--arena` 直接跑完整搜索。
- 输出三组：合计、补丁在暖方、补丁在冷方，外加 Wilson 95% 区间与 **Elo 及其区间**（`400·log10(p/(1-p))`）。
  **判定用「按种子配对」的区间与 p 值**（`pairedSummary`）：同一个种子两臂共享发牌/选将，有效样本量是种子数而非局数；
  两臂结果一致时配对区间会比把 2N 局当独立样本的 Wilson 更宽，这是对不确定性的修正，不是退步。
  区间用种子级 bootstrap，全部分叉/全部整对同胜负导致样本方差为 0 时回退到按种子数算的 Wilson（不报零宽区间）；
  p 值用精确 McNemar（整对赢 vs 整对输）。Wilson 区间仍保留为参考（`swing.json` 的 `ciWilson`）。[^pair]
- 历史流水（`.batch/arena-history.jsonl`）除原有字段外记录 `seedFrom`/`seedTo`、`ciMethod`、`pairSeeds`/`pairP`/
  `pairElo`/`pairEloCi`、`pairBreakdown`（整对赢 / 整对输 / 一胜一负 / 无有效局）、`segments`（按种子连续切两段的
  胜率与区间）与 `hypothesis`（`--hypothesis` 预注册假设原样留痕）。分段只用于看稳定性，不参与显著性判定。
- **种子切分纪律**：开发段（如 1000–1299）只做方向筛选，验收段（如 5000–5299）每个补丁只跑一次；
  筛选和验收不共用种子，避免在同一批种子上反复挑补丁把噪声挑成结论。2026-11 起的区间宽度参考
  （60 局约 ±13pp，200 局约 ±7pp，400 局约 ±5pp）是旧独立样本口径，配对口径以实际输出为准。

[^pair]: 配对口径定义在 `client/checks/engine/arena-stats.ts` 的 `pairedSummary` / `segmentPaired`，
   单进程 `_audit.ts` 与并行 `_arena-parallel.ts` 共用；`_audit-checks.ts` 的「配对统计」断言守住
   与行序无关、可复现、分段加权等于总胜率、强效应显著与记录字段。
- `--label` 给检查点起名，结果追加一行到 `.batch/arena-history.jsonl`（`--record` 可改路径）。这条流水就是
  「Elo 阶梯」，不要靠翻历史输出拼进度。
- `--calibrate` 只做对称性判定：空补丁下胜率显著偏离 50% 说明种子或座位有系统偏差，先修尺子再谈强弱。
  实测暖方单边优势明显高于「55–57%」的旧假设（同一批种子下暖方一侧可到 60% 以上），所以**只能看合计胜率**，
  单侧数字只用来发现偏差，不能当强弱结论。
- 「命中数」只统计**处理组补丁自己**登记的规则与开关（`rules[].id` / `experiments` 键）；默认开启的代码开关
  （`keep_*` / `gift_*`）在两侧都会记，算进来会让「补丁没生效」误报成「生效了但无差异」。

补丁的两种形态都能跑：`rules` 型（改分/否决/兜底/阈值）与 `experiments` 型（代码级开关，靠
`experimentOn(faction, name)` 只给处理组生效）。后者是架构层改动的标准做法，也是
[ai-strength-roadmap.md](ai-strength-roadmap.md) 里每一级落地的形态。

### 结论口径只有三种（`checks/engine/arena-verdict.ts`）

**架构层改动走的就是 `experiments` 开关**：同一份代码里，处理组真的执行了新判据、对照组没执行，
所以对称竞技场也能测出差异；`rules` 补丁只能改常数，改不了判据。要 A/B 一条行为改动，就把它做成开关。

判定分三种，混起来就会得错结论：

| 判定 | 触发 | 含义 |
|---|---|---|
| 基线（`calibrate`） | 补丁**完全没内容**（`rules` 与 `experiments` 都空）或显式 `--calibrate` | 空补丁下胜率应贴 50%，跑偏说明种子/座位有系统偏差 |
| 无测量面（`no-hits`） | 补丁有内容但整批**零命中** | 补丁根本没生效，不是「无差异」；不许当 Elo 零点 |
| 候选（`candidate`） | 命中了、样本够 | 才谈显著更强/更弱；`p ≥ 0.05` 只说「样本不足」 |

流水里的 `kind` 字段跟着这三档写（`calibrate` / `no-hits` / `candidate`），画 Elo 阶梯时只取 `candidate`
和零点 `calibrate`，`no-hits` 是「测量失败」必须先修开关自报命中（见 `CHANGELOG.md` F-241 / F-256）。

## 失误分类

定义在 `client/checks/engine/_mistakes.ts`：

| 类型 | 判定 | 说明 |
| --- | --- | --- |
| `missed-kill` | 目标已进入斩杀线，选择的不是伤害牌或酒/铁索前置 | 该杀不杀 |
| `focus-drift` | 集火目标明确，却去摸牌/上装备，且伤害候选的计划加权分不低于它 | 集火目标漂移 |
| `landlord-passive` | 地主首回合**整回合**都没有伤害或延时控制 | 地主首轮不压制 |
| `wasted-negate` | 无懈价值低于策略层门槛 `NEGATE_THRESHOLD`（当前 45），仍然打出 | 无懈换小节奏 |
| `missed-critical-negate` | 无懈价值 ≥ 85 且团队仍有牌，却选择放弃 | 该拦不拦 |
| `negate-backfire` | 锦囊已被抵消（打出前 `negatedBefore`）、又不是己方锦囊，仍然打出无懈 | 反制方向判反，把敌方锦囊放回队友身上 |
| `negate-counter-missed` | 己方锦囊被无懈、团队还有无懈，却选择放弃反制 | 该反制不反制 |
| `dodge-decline-lethal` | 手里有闪、未触发留闪逻辑，却硬吃致死伤害 | 该闪不闪 |

「反制方向」两个类型靠 `RespondTrace.meta` 的 `negatedBefore` / `counterDirection` 判定，
方向口径由 `ai-policy.ts` 的 `negateCounterDirection()` 统一产出，与 `negateScore` 共用：

- `none`：锦囊尚未被抵消，按威胁分级评分（不走反制分支）；
- `favorable`：己方锦囊被敌方无懈，反制回来有利；
- `backfire`：敌方锦囊已被挡下，反制会让它重新生效，等于把收益还回去。

> 这两个字段必须记录**打出前**的状态。`negateWindow.isCurrentlyNegated` 会被
> `handleNegateRespond` 翻转，`writeNegateTrace` 在其后才写 trace，所以 trace 里现成的
> `isCurrentlyNegated` 是打完后的值，不能拿来判方向（用错会把方向判反）。
> 同时 `negate-counter-missed` 要求 `teamNegates > 0`：团队没牌时放弃是唯一合法选择。

错误率 = 命中数 / 对应阶段决策数。比总胜率更敏感，适合验证“这处改动有没有减少某类失误”。

响应阶段的闪、桃、无懈、拼点与改判由 `RespondTrace` 记录候选与 `meta`；
自对弈的 `SelfPlayTrace` 允许只带 `respond` 而不带 `play`，两类决策分开统计。

局限：

- 只覆盖规则上明确错误的动作，不评价风格差异（例如主动留牌、提前布防）。
- `focus-drift` 依赖 `PlayTrace.objective`；目标层没有给出目标时不计。
- 求桃的“指定付款人”是团队协同策略，不把“后位队友付桃”判为失误。

## 按武将报表

```bash
cd client
npm run report:generals -- 100            # 四个将池各 100 局（完整搜索，单局较慢）
npm run report:generals -- 100 --fast     # 关闭 AI 搜索，适合批量跑样本
npm run report:generals -- 100 12 brawl   # 只跑乱斗池，出场阈值 12 局
```

同规则双 AI、随机选将，按将池分别统计每名武将的出场、胜率、存活率、平均残余体力与主帅/前锋分项。
50% 为无强弱信号基准；出场不足的武将单列。用于发现“武将偏强/偏弱”或“技能 AI 未接好”。
乱斗池规模远大于 2013 池，同样局数下每将样本少得多，需要更大局数才能得到稳定排名。
最新结果由命令在本地生成 `docs/reports/general-selfplay-report.md`（生成物不入库）。

### 技能覆盖探针

「按武将报表」回答的是强度，不回答「技能有没有接上」。没接好的技能只有一个表现：整局一次都不触发。

```bash
cd client
npm run probe:general -- --generals=xiahoushi,zhoutai --games=3
npm run probe:general -- --limit=20 --games=2 --seat=commander
```

- 双方同一套阵容、目标武将固定座位，避免随机选将把样本稀释到 1/4 以下；默认关闭推演搜索（1–3 秒/局）。
- 判定口径：统计该武将每个技能名在日志里出现的次数（日志行是 `{ seq, text }` 结构，取 `text` 再匹配）。
- 零触发分两档，不要混成一个清单：
  - **高置信（主动技零触发）**：主动技必须走一次发动询问、日志一定留痕，零触发就是没接上。
  - **低置信（被动 / 锁定技零触发）**：很多锁定技静默生效、本来就不写日志，只能靠更大样本与人工复核排除。
  限定 / 觉醒技整局不触发属正常（条件苛刻），两档都不列。
- 探针只回答「有没有接上」，不回答「打得对不对」；后者仍靠失误分类与成对胜率。
- 已知失败形态：技能有引擎实现、`SKILL_SCORE` 里也有分，但 `local-ai-play-candidates.ts` 里没有对应的
  `offer(...)`，于是 AI 从不报价 —— 表现为「有分无候选」。界甘宁【奇袭】就是这一类，已补候选并留断言
  （`_checks-ai`「界甘宁的【奇袭】会进入出牌候选」）。

## 批量自对弈入口

给小参数模型用的两条固定流水线；触发词与读文件约束写在仓库根 `AGENTS.md`。

| 目的 | 命令 | 搜索 | 默认规模 | 主要产物 |
| --- | --- | --- | --- | --- |
| 轻量自对弈（找崩溃/卡死/拒绝动作） | `npm run selfplay:bug -- --from=2000 --count=200` | 关闭 | 200 局，约 2–3 分钟 | `summary.txt`、`failing.jsonl`、`repro-*.json` |
| 自对弈复盘（找错手、评估 AI） | `npm run selfplay:review -- --from=3000 --count=4` | 完整 | 4 局，约 5–8 分钟 | `summary.txt`（失误分类+样本）、`summary.json` |
| 4v4 批量（AI 禁选布阵 + 7/8 号位置换 + 对局） | `npm run selfplay:four -- --from=4000 --count=4` | 关闭 | 默认与 bug 档同口径 | `summary.txt`、`games.jsonl`、`failing.jsonl` |
| 血战批量（AI 禁选布阵 + 替补 + 对局） | `npm run selfplay:bloody -- --from=6000 --count=4` | 关闭 | 默认与 bug 档同口径 | `summary.txt`、`games.jsonl`、`failing.jsonl` |

- 单局入口为 `checks/engine/_batch-game.ts`，由 `scripts/batch-selfplay.mjs` 逐局 spawn；
  每局独立超时（bug 30s / strength 900s），单局卡死不会中断整批。
- `--mode=four / bloody` 走同一调度器与产出格式：4v4 / 血战先由 AI 完成禁选布阵（4v4 还含 7/8 号位置换），再推进全 AI 对局；`--generals` 与 `--patch` 目前只支持 classic 模式。
- 产物在 `.batch/`（已忽略）。`games.jsonl` 保留每局终局摘要、最后 40 条日志、
  最近 8 个决策、拒绝动作、失误分类与终局哈希；模型只需读 `summary.txt` 和单个复现文件。
- 复现：`npm run repro -- --seed=2007 --pool=brawl --fast --dump=.batch/repro-2007.json`（`--pool` 省略即乱斗池）；
  单步复盘加 `--focus-step=N`，输出该步全部候选与搜索预算。
- `--repeat=2` 用同种子跑两遍并比较终局哈希，用于发现不确定性。
- 退出码只在 0 卡死/异常/超时/崩溃/协议错误、确定性一致且拒绝动作不超过
  `--allow-rejected`（默认 0）时为 0。

## 回归节奏

1. 改 AI 前：`--write` 存一份基线，跑三组胜率。
2. 改 AI 后：`npm run check` → `--check` → 三组胜率。
3. 看差异：预期方向内的变化才更新基线；胜率提升但某类失误上升，要单独说明。

## 搜索观测口径（分阶段 + 胜率区间）

`summary.json` 与 `games.jsonl` 里每局都带 `search.byPhase`、`search.byMacro`、
`mistakesByPhase`、`experimentFires`，批次层由 `scripts/batch-selfplay.mjs` 同名聚加，
`summary.txt` 输出 `分阶段：`、`宏线：` 两行。字段定义在 `src/engine/search-stats.ts`。

阶段归桶（`phaseOfDecision`）：

| 桶 | 来源 | 说明 |
| --- | --- | --- |
| 准备 / 判定 / 摸牌 / 出牌 | `turnPhase` 原值 | 只在出牌决策上有意义 |
| 弃牌 | `DiscardTrace`（`discard` 字段） | 只有真正溢出上限时才记录 |
| 响应 | 待响应窗口（`window='respond'`） | 与无懈共用 `RespondTrace`，必须按窗口分开 |
| 无懈 | 无懈窗口（`window='negate'`） | 同上 |

统计口径：

- **改写率 = `swaps / searches`**，分母只算真正进入搜索的决策；
  没进搜索的决策只进 `decisions`，不摊薄改写率。
- **每决策代表数 = `reps / searches`**，`marginSum` 是首选与次选分差合计。
- **出牌搜索**按 `search.details` 累加宏线：`reps`（被选为代表）、`chosen`（最终执行）、
  `priorSum`（规则先验）、`medianSum/medianCount`（推演中位数）。用来回答
  “哪条宏线真正决定结果”，而不是只看总改写率。
- **弃牌决策**（`DiscardTrace`）：`excess` 是溢出张数，`candidates` 给出每张手牌的
  保留价值与是否被弃。用来回答“弃牌有没有丢错牌”，不进 `searches`。
- **响应/无懈搜索**（`RespondTrace.search`）：窗口里只有「当前动作 / 放弃」两个候选，
  所以 `reps` 恒为 2；`baseKey` 是规则层选择，`chosenKey` 是最终执行，`swapped`
  表示推演推翻了规则层；`margin` 是两个候选的推演差。字段名与 `PlayTrace.search`
  同形，`byPhase` 的改写率因此可以跨阶段比较。
- **胜率区间**用 Wilson 95%（`scripts/lib/stats.mjs`）：`decided = warm 胜 + cool 胜`，
  平局不进分母；`summary.txt` 的 `胜率` 行同时打印区间与有效局数，
  样本量 < 20 时区间宽度会超过 20 个百分点，不能据此判定强弱。

已知缺口（写统计前先确认，别把手表当尺子）：

- `prepare`/`judge`/`draw` 没有决策轨迹：AI 只在 `ACTION` 阶段报价，
  这三个桶的 `decisions` 恒为 0，不代表没决策。
- 弃牌只在 `excess > 0` 时记一条轨迹；空弃牌阶段不计数，
  所以“弃牌决策数”是“真的弃过牌的回合数”，不是弃牌阶段总回合数。
- 响应/无懈只有两处推演（闪/杀响应、无懈窗口）带遥测；拼点、改判、
  分段选择等其它 pending 仍只有规则分，`searches` 为 0。
- 搜索只改写排序、不改写动作合法性；`swaps` 统计的是“规则首选被推翻”，
  与胜负没有必然关系，判定收益仍要看成对种子的胜率区间。

校验方式：

```bash
cd client
npm run check                                    # 含 checks/engine/_checks-ai.ts 的搜索观测断言
node scripts/batch-selfplay.mjs --profile=bug --from=2400 --count=2 --out=.batch/verify-stats
node -e "const s=require('./.batch/verify-stats/summary.json'); console.log(s.search.byPhase, s.winRate)"
```


## 历史实验记录

2026-11-15～11-19 的实验流水已迁到 [log/2026-11-selfplay-experiments.md](../log/2026-11-selfplay-experiments.md)：
阶段 A/B/C 的成对 A/B、逐将策略与团队伤害/给牌/留牌模型验证、宏动作 PIMC、搜索改写初筛、
叶节点量纲校准、ISMCTS 原型、预算与 CI 拆分、逐将上游吸收。
本文只保留当前口径、命令与回归节奏；历史样本量与胜率以那份记录为准，不要据此重算。

---

## 相关文档

- 工程结构与命令：[arch-overview.md](arch-overview.md)
- 历史实验流水：[log/2026-11-selfplay-experiments.md](../log/2026-11-selfplay-experiments.md)
- 标签校准：[data-general-calibration.md](data-general-calibration.md)
