# 接手认知成本体检（2026-12-08）

> 只读分析，不改代码。视角是「一个能力强、但完全不了解这个项目的人，明天来接手」。
> 12-07 的 `engine-structure-review.md` 回答的是「结构债怎么还」；本文回答的是「他为什么会读不懂、卡在哪、先修哪里最省他的时间」。
> 文中数字为 2026-12-08 快照，复算命令见 §6。

## 0. 结论

**这个仓库对新人不是"难在规则复杂"，而是"难在没有一张能信的地图"。**

- 规则本身（三国杀结算）是可学的；真正的成本来自**同一件事有 3–4 套并存的做法**，而文档只描述了其中一套。
- 最贵的不是最大那几个文件，是**每个技能散在多处、每处都不写"为什么在这里"**。
- 量级判断：能独立改一个武将技能 ≈ 半天到一天；能独立动一次结算或回合主干并验证 ≈ 三天到一周；能判断结构性改动是否安全 ≈ 三到四周；接管全项目 ≈ 两到三个月。这个估计的依据是「一个技能跨 11 个文件、新增一个武将动 6–8 处、验证入口 8 类」。

同时要说清楚：**这个仓库的基础设施是同类项目里少见的完备**——140 个检查文件、48,328 行断言、依赖守卫、文档分流规则、体积与性能预算。问题不在"缺纪律"，而在"纪律已经长成一套只有作者能读的工艺"。

## 1. 认知成本量化

| 指标 | 数值 | 对新人意味着什么 |
|---|---|---|
| 前端源码 | 365 文件 / 144,239 行（`engine` 292 / 119,443，其中 `game-actions` 201 / 71,942） | 通读一遍按 100 行/分钟 ≈ 24 小时，理解需要重读，实际 70–100 小时 |
| 技能包 | 133 个 `*-skills.ts` | "醉锋在哪个文件"没有可推理的答案 |
| 技能处理器登记 | 172 处 `registerSkillHandler` | 注册发生在模块求值，漏加载的后果是"武将永远白板" |
| 被动挂载 | 245 个 `export function maybe*`、87 个 `export function trigger*`、248 处 `register*Hook` | 同一概念四种挂法，选哪个靠口耳相传 |
| `hasSkill` 调用 | 1,153 处 | 每一处都要知道一个拼音技能 id |
| 待响应上下文 | 1 个类型 908 个可选字段（`pending-context.ts` 1,169 行） | 想知道某技能用哪些字段只能 grep |
| 依赖注入 | 54 个 `init*`、49 个 `*Deps` 接口、476 个字段其中 **234 个是 `any`** | 类型系统在最需要它的胶水层失效 |
| 检查 | 140 文件 / 48,328 行（约占源码 1/3）+ 27 个 mjs 脚本 | 改一行要判断该跑哪几片 |
| 最大单体 | `generals.ts` 6,959 行；`GamePage.tsx` 4,937 行（单组件 34 个 `useState`、12 个 `useEffect`） | 两个"必须通读才知道边界"的文件 |

**路径长度**：以「潜龙」为例，它出现在 11 个文件——`caomao-sp-skills.ts`（触发与实现）、`damage-aftershock.ts`（锚点声明）、`skill-asks.ts`（29 处，含 `confirmCaomaoQianlong` 的完整实现）、`ai-respond-branches.ts`、`local-ai-play.ts`、`pending-context.ts`、`generals.ts`、`index.ts`，再加 UI 与肉鸽各一处。一个技能的"全貌"不存在于任何单一文件。

## 2. 五类具体障碍（都带实例）

### 2.1 命名：文件名记录的是"哪天写的"，不是"里面是什么"

- **41 个 `brawl2-skills.ts` … `brawl46-skills.ts`** 是批次编号，与内容无关。实测 `brawl10-skills.ts` 里是陈群【定品】与孙权【制衡】；`brawl24-skills.ts` 是朱儁两个技能。同一武将还会被拆到两个批次（`zhurong_sp_*` 在 `brawl3`，`zhurong-mou` 在 `new-brawl-skills`）。新人无法建立"武将 → 文件"的映射。
- **同一个武将三种文件顺序**：闪系武将 id 是 `<名>_shan`（`sunjian_shan`），文件名也是 `sunjian-shan-skills.ts`，但 12-07 的评审日志里写的是 `shansunjian-skills.ts`、`shanzhanghe-skills.ts`、`shanzhujun-skills.ts`——这三个文件名**在仓库里不存在**（见 §2.5）。
- **`-tail` / `-b` / `-post` 这类后缀没有语义**：`respond-tail.ts`、`card-play-tail.ts`、`local-ai-play-tail.ts`、`turn-finish.ts`，以及 `skill-asks-b.ts`（文件头自述"由 skill-asks.ts 拆出（executeQingxi … 文件末尾）"）。名字只说"这是后半段"，不说后半段是什么。
- **`skill-asks-b.ts` 里混着通用工具与技能实现**：`equipCountOf`、`reduceMaxHp`、`gainArmorPoints` 这种谁都可能用的工具，和 `executeQingxi`、`maybeXianyingEnd`、`applyDongxuForm` 挤在一个叫"询问-b"的文件里。要找 `reduceMaxHp` 的定义，没有任何线索指向这里。（已修：见 §8）
- **8 种拼音版本后缀**：`_jie`(89) / `_sp`(36) / `_zu`(26) / `_mou`(22) / `_shen`(8) / `_jing`(7) / `_xing`(7) / `_shan`(5)。界、SP、族、谋能猜，`_jing` 与 `_xing` 不能——我自己就是靠读 `generals.ts` 才确认的。
- **英文词与中文概念的映射不固定**：`GeneralRole = 'core'|'damage'|'tank'|'support'|'control'` 与 `PositionRole = 'support'|'card'|'blade'|'burst'|'control'|'tank'|'heal'` 并存，`card`=牌差、`blade`=菜刀、`burst`=爆发，只能靠猜。

### 2.2 抽象过度：把"代码位置"抽象成了"领域概念"

最典型的是 `damage-aftershock.ts` 的 21 个阶段：

```
afterHp / afterDamage / afterDamageAny / afterDamageAlive / afterDamageAliveEarly
afterDamageAliveJinjin / afterDamageAliveJinjinSource / afterDamageAliveShanzhuan
afterDamageAliveCard / afterDamageCard / afterDamageCardPost / afterDamagePitian
afterDamageChuanwu / afterDamageSettled / afterDamageAliveTail / afterDamageAliveAsk
afterDamageBoth / afterDamageBothTail / ninge / fudou + beforeDamageTakenAccrual
```

这些名字的含义是"在 `damage.ts` 里，紧挨着某个还没搬走的 helper 的那一行"，不是任何可独立理解的规则。`afterDamageAliveJinjinSource`（矜谨的来源侧）与 `afterDamageAliveShanzhuan`（擅专之前）差在哪，只有读过 12-07 日志 §6.22/§6.24 才知道。`ninge`/`fudou` 干脆用技能名当阶段名，与其余 19 个的命名法完全不同。

`dying-hooks.ts` 同理：一个濒死/阵亡流程挂了 15 组 `register…/run…`（`dyingStart`、`dyingEntry`、`dyingQueue`、`dyingRescueAskTail`、`deathKillerAfterAsk`、`lostSkillCleanup`…），因为每搬走一个武将的内联块就新开一个位置。**钩子系统的收益是真实的**（`damage.ts` 的 `hasSkill` 从 43 降到 0），但代价是"位置"被永久固化成了 API。

第二处过度抽象是**依赖注入**：为断环造了 54 个 `init*`，49 个 `*Deps` 接口共 476 个字段，**其中 234 个写成 `any`**（`TurnFinishDeps` 里就是 15 个 `any`）。为了让环消失，类型检查在这个最脆弱的接缝上被关掉了——`initTurnFinish({ triggerLiangyinIn: 从别的模块 import 的同名函数 })` 写错签名，`tsc` 不会报。

第三处是**四套并行的武将分类表**，都按 generalId 手工维护：

| 表 | 规模 | 使用者 |
|---|---|---|
| `GENERAL_ROLES`（general-meta.ts） | 287 条 | AI、界面 |
| `POSITION_ROLE_BY_ID`（position-roles.ts） | 46 条（其余回退） | 布阵评分 |
| `general-archetypes.ts` | 8 大类 / 29 子流派 / 14 细标签 | 引擎、AI、界面共用口径 |
| `general-tags.ts`（由 xlsx 生成） | 375 条 | 标签评分、校准 |

新增一名武将系统会问"你改了哪几张表"，而没有任何断言要求四张表的 id 集合一致。

### 2.3 职责不清：三个文件同时在做好几件事

- **`game-actions/index.ts`（2,088 行）**：桶文件 + 60 个技能处理器登记 + 54 处 `init*` 装配 + re-export 表 + 加载顺序清单。设计文档写的是"`index.ts` 只剩入口调度与对外导出"——**与事实不符**。所谓"拆分完成"，其实是把逻辑挪到了这个文件里。
- **`card-play.ts`（2,638 行，93 处 `hasSkill`）**：通用原语（`maybeDoubleSwords`、`gainRandomCardFrom`、`distanceTooFarText`、`slashDamageOpts`）与约 90 个单武将函数（`triggerQizhi`、`triggerZhengrong`、`triggerTushe`、`maybeQianxun`…）交错排列，前缀 `trigger*`/`maybe*` 混用。想知道"使用【杀】的通用流程"必须跳过几十段武将分支。
- **`skill-resolve.ts`（40 处 `hasSkill`）/ `damage-triggers.ts`（49 处）**：这两处是**守卫边界之外的同一种债**。`_import-guard-check` 只把 `damage`、`dying`、`legal-actions` 三个文件按"0 条直连"受检，于是耦合就近搬到了 `damage-triggers`、`card-play`、`skill-resolve`、`index`（13 处）。**守卫定义了边界，债就搬到了边界外一行**——这是本轮最值得记住的一条结构教训。
- **回合阶段文件是 129 个 `maybe*` 的调用清单**：`turn-start-phase.ts` 34 个、`turn-end-phase.ts` 22 个、`turn-finish.ts` 25 个……每个 `maybeXxx(state, general)` 都要跳到某个技能包才知道它做什么。回合流程的"主干"其实是 129 条武将特例的串行列表。

### 2.4 需要大量上下文才能读懂的部分

- **908 个上下文字段**。`PendingContext` 是一个扁平大袋子，按拼音字母序排列（`anxuReceiverIndex`、`aocaiTried`、`biejunPrevent`…）。类型化解决了"拼错不报错"（这是真进步），但没解决"这个字段属于哪个技能、由谁写、被谁读"。`_context-keys-check` 只验证"读必有写"，不验证归属。
- **1,153 处 `hasSkill` + 拼音 id**。读任何一行都要在脑内解码 `xunyou_zu_baichu`、`wangji_jie_qizhi`。
- **同一概念的四种挂法并存**：① `registerSkillHandler`（主动技，172 处）② `register*Hook`（被动，248 处）③ 静态 `maybe*`/`trigger*` 直接 import 调用（332 个导出）④ `init*` 注入回调。新人无法判断"我这个技能该用哪种"，文档也只写了 ②③ 两种。
- **验证入口有 8 类**：`npm run check`（多分片）、`check:ci`、`check:regression`、`check:selfplay:fast`、`selfplay:bug`、`selfplay:review`、`budget`/`budget:perf`、`bench:budget`。改一处该跑哪些，靠 `checks-manifest.json` 与经验。

### 2.5 文档漂移：当前架构的唯一地图是一份日期日志

- `docs/design/arch-overview.md` 是新人第一个会读的文件，它提到"钩子"1 次，"锚点"0 次，`aftershock` / `damage-prevent` / `dying-hooks` 各 0 次。也就是说，**现在决定"技能逻辑住哪"的那套机制，在设计文档里不存在**；唯一的说明是 `2026-12-07-engine-structure-review.md` 那篇 600 多行的施工日志。
- 该日志里 3 个文件名与仓库不符（`shansunjian-skills.ts` → 实际 `sunjian-shan-skills.ts`；`shanzhanghe` → `zhanghe-shan`；`shanzhujun` → `zhujun-shan`）。日志记的是当时的意图，不是最终的落点。
- 设计文档说"技能包只登记、核心不认人"，而实际仍有 24 个文件直接 `import` 技能包取函数（含 `card-play.ts`、`skill-resolve.ts`、`damage-triggers.ts` 这类核心路径）。

## 3. 简化方案

排序原则：**先让新人能查到，再让命名可信，最后才动结构**。每条都写了断言，符合仓库"修复前会失败"的纪律。

### P0 先做：把口耳相传变成可查的表（不动行为）

| 动作 | 做法 | 断言 | 风险 |
|---|---|---|---|
| ① 技能归属索引 | 在 `skill-registry` 的登记函数里记录 owner 模块（loader 侧包一层即可），产出 `docs/reports/skill-owner-index.md`：`skillId → 文件 → 挂载方式(handler/hook/静态 export) → 锚点/order` | 新增 skillId 未出现在索引即红；索引与源码不一致即红（生成命令进 CI） | 低，纯扫描 |
| ② 锚点总表 | 扫 `damage-aftershock.ts` / `dying-hooks.ts` / `damage-pre-*` 等 14 个注册表，产出「阶段 → 订阅者(order) → 调用点文件:行」，进 `docs/reports/engine-anchors.md` | 表与源码不一致即红 | 低 |
| ③ 把债写进守卫边界内 | `_import-guard-check` 增加 `hasSkill` 棘轮：`damage-triggers` 49 / `card-play` 93 / `skill-resolve` 40 / `index` 13，只许降 | 任一文件 +1 即红 | 低，只读文本 |

做完这三条，新人不必先读 600 行日志——"这个技能在哪、挂在哪个时点、谁在调它"变成查表。

### P1 再做：命名与类型的机械修正（低风险，可分批提交）

| 动作 | 做法 | 断言 | 风险 |
|---|---|---|---|
| ④ 文件名对齐 generalId | 定规则「`<prefix>-skills.ts` 的 prefix 必须是某个 generalId 或其后缀」，先修文档 3 处错误引用，再让 check 兜住后续新增 | 新包名不符合即红 | 低 |
| ⑤ 拆 `skill-asks-b.ts` | 6 个通用工具（`equipCountOf` / `reduceMaxHp` / `gainArmorPoints` / `borrowHolderCandidates` / `virtualTrickTargetCandidates` / `virtualTrickUsable`）移入 `base.ts`；其余按武将归位，`-b` 这个名字消失 | 拆完 `tsc` 0、相关检查片全绿 | 中低，纯搬家 |
| ⑥ `Deps` 去 `any` | 234 个 `X: any` 改成 `X: typeof X`（导入同名时可直接机械替换） | 改完 `tsc` 通过；每改一批配一次 `check:selfplay:fast` | 低，但可能立刻暴露一批旧错（这正是收益） |
| ⑦ 统一被动动词 | 写进 design：`maybe*` = 可能弹询问、返回 void；`trigger*` = 条件成立即触发。现有 245/87 混用，新代码按此收敛 | 新导出名与返回值形状不符即红 | 低 |

### P2 最后：结构与口径（会碰行为，逐条配 A/B）

| 动作 | 做法 | 断言 | 风险 |
|---|---|---|---|
| ⑧ `index.ts` 三合一拆开 | 新建 `bootstrap.ts` 承担加载顺序、60 个 handler 登记、54 处 `init*` 装配；`index.ts` 只留 re-export | `index.ts` 内不得出现函数体 / 调用表达式 | 中，求值顺序敏感，需 20 局 `--fast` 对比 |
| ⑨ 上下文前缀规范 | 908 个字段按 `<skillId>` 前缀命名（共享字段进白名单），`_context-keys-check` 增一条「字段名必须以归属技能 id 开头」 | 新字段不带前缀即红 | 中，改名量大但机械 |
| ⑩ 四张表收成一张 | 先加「同一 id 在四张表里同时存在或同时缺席」断言，再把 `GENERAL_ROLES`/`POSITION_ROLE_BY_ID` 改为由 `general-archetypes` 派生 | 覆盖集不一致即红 | 高（AI 评分会动），必须先断言后改 |
| ⑪ `GamePage` 拆分 | 第一步只抽纯函数视图模型到 `pages/game/selectors.ts`，第二步按区域抽组件 | 拆分前后同种子同 `hashAgg` | 低（纯搬家）→ 中 |

### 明确不建议现在做

1. **把 41 个 `brawlN-skills.ts` 按武将改名**：要动 133 个包的 import 与 24 处直连，收益是"名字好看"，而 ① 落地后"在哪"已经可查。等 ① 稳定后再议。
2. **按行数拆 `respond*` / `skill-*`**：它们是分派表（`respond-confirm-cases.ts` 124 个导出），切开不减环。
3. **动 AI 的 11 文件环**：`ai-mcts` / `ai-pimc` / `ai-ismcts` 三个名字先写清"谁包谁"就够；拆结构必须配胜率 A/B。
4. **先删表再加断言**：⑩ 若反过来做，AI 评分会静默漂移且无法定位。

## 4. 如果只做一件事

**写一篇 `docs/design/arch-trigger-model.md`**：把四种挂法、21+15 个锚点的语义、`order` 的约定、以及"新技能该选哪种"写清楚，并把 §3 ①② 生成的表挂进去。

理由：现在的架构知识全部沉在 `docs/log/` 的施工日志里，而 log 按约定"允许写当时的片数与行号"，天生会过期。新人读 log 会得到一份过期的地图，读 design 会得到一份缺页的地图。**把地图从 log 搬到 design，是这一轮投入产出比最高的一步。**

## 5. 附：新人第一周的建议路径（给接手者）

1. `README.md` → `docs/design/arch-overview.md` → 本文 §1/§2（知道哪里会踩空）。
2. 跑通 `npm run check`（先看 `checks-manifest.json` 有哪些片），再跑 `npm run dev:client` 打一局。
3. 走三条链路，每条只追一次：**一张【杀】从使用到结算**（`card-play` → `respond` → `damage`）、**一次濒死**（`dying` + `dying-hooks`）、**一个技能**（挑一个只有单文件的，如 `zhoutai-skills.ts` 的不屈）。
4. 再看 `generals.ts` 里一名武将的全部字段，对照四张分类表，理解"新增一名武将的成本"。
5. 最后才碰 `GamePage.tsx` 与 AI 层。

## 6. 复算命令

```bash
# 体量
cd client/src && find . -name '*.ts' -o -name '*.tsx' | xargs wc -l | tail -1

# 挂载方式计数
grep -r "export function maybe" src/engine | wc -l
grep -r "export function trigger" src/engine | wc -l
grep -r "register[A-Za-z]*Hook(" src/engine | wc -l
grep -r "registerSkillHandler" src/engine | wc -l

# 上下文与注入
grep -c "^\s\{4\}[A-Za-z_][A-Za-z0-9_]*\??:" src/engine/pending-context.ts
grep -r "export function init" src/engine | wc -l
grep -rn ": any" src/engine | wc -l

# 债在边界外
grep -c "hasSkill(" src/engine/game-actions/damage-triggers.ts
grep -c "hasSkill(" src/engine/game-actions/card-play.ts
grep -c "hasSkill(" src/engine/game-actions/skill-resolve.ts
```

## 7. P0 落地（2026-12-08）

三条全部落地，且都带"改前会失败"的反证。

| 原计划 | 落点 | 说明 |
|---|---|---|
| ① 技能归属索引 | `npm run map:skills -- --owners` / `--id=<技能id\|中文名\|武将>` | 没写成 `docs/reports/*.md`：`reports/` 整个目录被 gitignore，新人 clone 下来看不到，等于没做。改成**命令 + 设计文档里的表** |
| ② 锚点总表 | `docs/design/arch-trigger-model.md` 第三节（172 行，`npm run map:anchors` 生成） | 唯一实现在 `checks/repo/_skill-map-check.ts --print-anchors`，脚本只负责调它并回写标记块 |
| ③ 边界外棘轮 | `_import-guard-check.ts` 新增 `HAS_SKILL_OUTSIDE_BASELINE`：`damage-triggers` 49 / `card-play` 93 / `skill-resolve` 40 / `index` 13 | 只许降；新逻辑要么搬进包、要么挂锚点 |

新增的检查片 `checks/repo/_skill-map-check.ts` 一并把三条历来靠人肉守的约定写成了断言：

- 同一技能 id 只在一个文件登记（重复会被 `Map.set` 静默覆盖，实际生效的取决于加载顺序）；
- 同一挂载函数 + 同一首参内 `order` 不重复（相等时先后退化为模块求值顺序）；
- 没有空技能包（136 个包至少挂了一样东西）。

反证（注入后均 FAIL、随后还原）：

```text
card-play.ts 加一处 hasSkill           → engine/game-actions/card-play.ts: 94 处（基线 93），退出码 1
zhugejin-skills.ts 重复登记一个 id      → 主动技|caomao_sp_qianlong: 两个文件
arch-trigger-model.md 篡改一行锚点表     → 锚点表已与源码不一致
```

两个附带发现：

- **顺带修的既有红**：`skill-packages.ts` 的字符串清单漏了 `brawl43-skills`（该包早已 `import` 且已
  `initBrawl43Skills(deps)`，只是清单少一行，`_skill-packages-check` 因此红）。`SKILL_PACKAGES` 只被检查
  读文件文本、没有运行时消费点，补这一行不影响行为。
- **未解决的既有红**：`_checks-engine-rules.ts` 的谋弈 10 条断言在 HEAD 就是红的（`_checks-engine-rules.ts`
  本身未被本批改动），因此 `npm run check` 全量仍未绿。已留给该功能的作者，本批不动。

## 8. P1 落地（2026-12-08）

| 原计划 | 落点 | 结果 |
|---|---|---|
| ④ 文件名对齐 `generalId` | `_skill-map-check.ts` 断言 6（`BATCH_NUMBERS` 42 个编号 + 文件数必须相等） | 只做「不再新增批次名」；改名留到合并旧包时做 |
| ⑤ 拆 `skill-asks-b.ts` | 6 个函数按层拆走 + 改名 `skill-asks-branches.ts` | 原计划写错了，按修正后的层次做，见下 |
| ⑥ `Deps` 去 `any` | 11 个接口 169 个字段 → 剩 8 个；`_import-guard-check.ts` 新增断言 E 锁基线 | 161 个机械替换 + 10 个靠补 `export` |
| ⑦ 出口动词 / 文件名约定 | `arch-trigger-model.md` 第六节 | `maybe*` / `trigger*` / `apply*` / `execute*` 的判据与现状 |

**⑥ 的做法**：注入的动机就是「不 import」以免循环依赖，所以类型不能写成 `typeof X`，只能写在
`typeof import('./x').name`——类型位置的 import 运行时被擦除，不产生依赖边。

- 161 个：目标在别的文件里有唯一 `export`（含 `export { a }` 名单）→ 脚本替换。
- 10 个：目标在 `turn-manager.ts` 里只是普通 `function`，补 `export` 后即可引用，共 6 个函数
  （`triggerZhiming` / `triggerXingbuPrepDiscard` / `maybeFeiyang` / `resumeGuixiangPhase` / `factionName` /
  `triggerLiangyinIn`）；`ZHENLIE_TRICK_NAMES` 本来就在 `skill-core.ts` 导出，只是引用没写类型。
- 8 个没动：全部指向 `game-actions/index.ts` 的内部辅助（`gainedHandBaseline` / `ownershipBaseline` /
  `tuxiPickCap` / `tuxiShownCard`（两个文件各一处）/ `continueYingtuGive` / `dropLuoyingAskFor` / `pushHuiyunOptions`）。
  没有顺手给桶文件加 `export` 去凑类型：守卫的意图是「从具体子模块导入」，反向加宽桶文件出口等于把债挖深；
  这 8 个随 P2 拆 `index.ts` 时跟辅助一起迁出。
- 顺带把各文件模块级 `let x: any` 统一成 `let x: <Interface>['x']`（`turn-end-phase.ts` 已有的写法），
  否则接口有类型、持有变量的那一侧还是 `any`，等于白改。
- `tsc` 全程 0 报错，说明这些注入点的签名本来就是对的——之前只是没有任何类型能替它们把关。

**⑤ 按修正后的层次落地**：原方案说「6 个通用工具移入 `base.ts`」，实际只有 3 个是通用工具。
`borrowHolderCandidates` / `virtualTrickTargetCandidates` / `virtualTrickUsable` 都调 `isZhichiImmune`
（在 `skill-core.ts`），而依赖方向是 `skill-core → base`（1 处）、反向 0 处；搬进 `base.ts` 会凭空造出
`base ↔ skill-core` 的运行时环。所以按层分家：

| 搬什么 | 搬到哪 | 为什么是这一层 |
|---|---|---|
| `equipCountOf` / `reduceMaxHp` / `gainArmorPoints` | `base.ts` | 纯函数，只依赖 `addLog` / `getGeneralName`，谁都可能用 |
| `borrowHolderCandidates` / `virtualTrickTargetCandidates` / `virtualTrickUsable` + 私有 `hasCardInAnyArea` | 新建 `skill-candidates.ts` | 要读 `isZhichiImmune`（`skill-core`），只能落在 `base` 之上；候选判断被技能流程、AI、可用性判定三方共用，比武将实现低一层 |
| `AOE_VIRTUAL_TRICKS` 常量 | `base.ts`，`respond-tail.ts` 原样再导出 | 候选层也要用它，而 `respond-tail → skill-candidates` 会成环（实测 `respond-tail` 已能到达 `skill-asks-branches`）；纯常量属于最底层 |
| `skill-asks-b.ts` 本体（21 个技能实现/询问分支） | 改名 `skill-asks-branches.ts` | `-b` 只表示"第二个文件"，无语文；新名说的是内容（询问分支） |

搬动前后零行为改动：函数体逐字照搬（分文件时只补了类型与注释），日志文案未动。引用面只改了 3 处
（`skill-asks.ts` 的导入与再导出、`xiaofan-usable.ts` 的导入、`turn-finish.ts` 的类型引用），
其余 19 / 17 / 14 处调用点仍从 `skill-asks.ts` 取到——`skill-asks.ts` 保留同名再导出，避免一次性改几十处 import。

搬迁前先用只读图探针确认「新边不成环」（`base/ skill-core / respond-tail / target-predicates` 均无法回到
`skill-asks*`），再动手；`_import-guard-check.ts` 的 `HAS_SKILL_OUTSIDE_BASELINE` 里该文件的路径同步改名，
否则棘轮会静默漏掉这个文件。

反证（注入后 FAIL、随后还原）：

```text
turn-phase-flow.ts 加一个 __probeAny: any   → 注入接口没有新增 any 字段（退出码 1）
新建 game-actions/brawl47-skills.ts 空文件   → 技能包文件名没有新增批次号（退出码 1）
```

验证：`npx tsc -b` 退出 0；`npm run check -- import-guard skill-map skill-packages doc-links` 全绿；
`skill-id`（351 个文件 / 2193 处）、`context-keys`（801 个被读取键）、`_checks-skill-asks`、
`_checks-skills-4`、`variant`、`legal` 复跑全绿；`npm run map:anchors` 重新生成后 172 行锚点表与源码一致。

另外把 `2026-12-07-engine-structure-review.md` 里三个**仓库中不存在**的文件名就地改正
（`shansunjian` / `shanzhanghe` / `shanzhujun-skills.ts` → `sunjian-shan` / `zhanghe-shan` / `zhujun-shan-skills.ts`，
id 顺序是 `<名>_shan`）——这类错引会让接手者按图索骥找不到文件。

## 相关文档

- 结构与依赖债（上游）：[2026-12-07-engine-structure-review.md](./2026-12-07-engine-structure-review.md)
- 模块职责与入口（需要补写钩子机制）：[../design/arch-overview.md](../../design/arch-overview.md)
- 依赖守卫现状：[../../client/checks/engine/_import-guard-check.ts](../../../client/checks/engine/_import-guard-check.ts)
- 上下文键检查：[../../client/checks/engine/_context-keys-check.ts](../../../client/checks/engine/_context-keys-check.ts)
