# engine 结构体检（2026-12-07）

> 只读分析。文件数与行数为当时快照（随武将/技能增加会变），结论是结构判断，不是性能结论。
> 复算脚本：`client/.batch/engine-graph2.mjs`（含副作用导入的依赖图 + Tarjan 环）、`engine-stats.mjs`、`engine-size.mjs`。

## 0. 结论

**需要优化，但只做两件靶向的事**：先解开「核心结算反向认识具体武将」，再把「靠 import 副作用注册技能包」收敛成一处。
不建议按行数拆文件，也不建议动 AI 的环——它的收益要靠胜率 A/B 才说得清，当前风险大于收益。

## 1. 体量与形状

- 189 个文件、116,306 行。`game-actions/` 99 个文件 67,586 行；engine 根目录 90 个文件 48,720 行（两层平铺，根目录已偏挤）。
- 超过 1,000 行的 20 个：`generals.ts` 6,861（明细表）> `skill-asks.ts` 2,984 ≈ `respond.ts` 2,966 ≈ `card-play.ts` 2,890 ≈ `ai-respond-branches.ts` 2,860 > `respond-confirm-cases.ts` 2,734 ……
- 内部依赖 2,851 条。出边最大：`game-actions/index.ts` 105、`respond.ts` 95、`skill-resolve.ts` 94；
  入边最大：`generals.ts` 129、`game-state.ts` 123、`game-actions/base.ts` 106、`card-utils.ts` 103。
- 6 个强连通环：**47 个文件**（38 个 game-actions + 9 个 turn）、**14 个**（damage / dying × 技能包）、**11 个**（AI）、
  6 个（核心原语）、2 个（`general-metrics ↔ combat-stats`）、2 个（`legal-actions ↔ brawl17-skills`）。

## 2. 设计意图与实际分层

| 层 | 代表文件 | 意图 | 实际 |
|---|---|---|---|
| 数据/索引 | `generals.ts`、`general-tags.ts`、`general-archetypes.ts` | 被所有人读，不反向依赖 | 达成（`generals` 被 129 个文件引用） |
| 原语 | `game-state`、`deck`、`rng`、`card-utils`、`skill-state`、`pending-context`、`negate` | 只依赖类型 | 大体达成，6 文件环里两处是 `import type`，一处（`card-utils ↔ card-name-length`）是刻意且已注释的 |
| 核心结算 | `damage`、`damage-triggers`、`dying`、`judge`、`pindian` | 不认识具体武将 | **未达成**：直接 import 20 条具体武将模块 |
| 入口/调度 | `game-actions/index`、`options`、`legal-actions`、`respond*`、`skill-*` | 向上组装、向下调用 | 互相直连成 47 文件环；桶文件边界只靠 `_import-guard-check` 局部看守 |
| 技能包 | 48 个 `*-skills` / `*-kuangao` | 叶子，只登记 | 反向调用 `damage` / `dying`，与核心结算互为环 |
| AI | `local-ai`、`local-ai-play*`、`ai-*` | 编排 → 评估 → 候选 | 11 文件环（编排与评估互相取用） |

## 3. 三处结构债

### 3.1 核心结算反向认识具体武将（是 14 文件环的根）

- `game-actions/damage.ts` 直接 import 8 个武将模块（`caomao-sp-skills`、`brawl6-skills`、`brawl7-skills`、`brawl11-skills`、
  `caoren-skills`、`lvboshe-skills`、`brawl24-skills`、`brawl29-skills`），调用 `maybeQianlongDamage` / `hongyiOwnerActive` /
  `maybeHuanshiMission` / `armorDisabledByWuqian` 等具名函数。
- `game-actions/dying.ts` 同样 8 个，`legal-actions.ts` 4 个（`yujinBlocks` 等）。
- 后果已经显形：`brawl18-skills.ts` 的注释写明「brawl18 会被 dying.ts 引用，若在模块顶层调 `registerDamageHook`
  会撞上 `damage → dying → brawl18` 的环（`damageHooks` 还没初始化）」，于是改成由 `index.ts` 在初始化阶段注册。
  也就是说，同一件事已经有两种注册姿势：核心直连一批、初始化回调一批。
- 反向依赖的代价：新增一个武将技能若要在伤害/濒死阶段生效，必须改核心文件（`damage.ts` / `dying.ts` / `legal-actions.ts`），
  这与「技能包只登记、核心不认人」的约定相反。

### 3.2 技能包靠 import 副作用注册，且清单被复制了 16 份

- `skill-registry` 的登记发生在模块求值；漏加载的症状是「武将永远白板」，所以每个可能被单独加载的入口都自己把整包列表 import 一遍。
- 实测：`*-skills` / `*-kuangao` 的**纯副作用 import 共 601 行，分布在 `game-actions/index.ts` 与 `skill-packages.ts` 之外的 16 个文件**，单个文件 40–48 条
  （`skill-asks`、`skill-asks-b`、`skill-hooks`、`skill-response` 各 48 条）。
- 技能包入边最高 24（`brawl12-skills`、`new-brawl-skills`），即 24 个文件重复加载同一包。
- 已有 `skill-packages.ts` 只 import 需要 `init*Skills(deps)` 的 28 个包，目录里共 48 个包，其余 20 个就靠这 601 行散装加载。

### 3.3 47 文件大环：结算、响应、阶段三块没有边界

- 环内 38 个 `game-actions` + 9 个 `turn-*`；`card-play → respond → skill-* → turn-*` 任意两点之间都能直接引用。
- 现有守卫只做两件窄事：桶文件 `game-actions/index` 只许 4 个存量引用者、`responses/*` 不许回引 index（6 个待还）。
  真正成环的主体（`respond*` ↔ `skill-*` ↔ `turn-*`）没有断言。
- 影响不在运行时（都是函数级引用，`tsc` 与 84 项检查全绿），而在改动半径：任何结算改动都可能牵动整块，回归只能靠全量自对弈兜。

## 4. 建议的顺序（每条都能先写断言）

| 步 | 动作 | 断言 | 风险 |
|---|---|---|---|
| P0 | 先把债表立起来：`_import-guard-check` 增两条基线——① 核心文件（`damage`/`dying`/`legal-actions`）不得 import `*-skills`，基线 20 条只许变短；② 除 `index`/`skill-packages` 外不得重复 import 技能包，基线 601 行只许变短 | 基线一旦写入即锁定现状，**新增一行就红**（不是修完才红） | 低（只读源码文本） |
| P1 | 解 3.1：20 条直连改成注册钩子。**已全部落地**：P1a `legal-actions` 4 条（§6.1）、P1b-1 `damage` 扣血后 5 条（§6.3）、P1b-2 `damage` 余 4 条（§6.4）、P1b-3 `dying` 8 条（§6.5） | 三个核心文件按 0 条受检，新增即红；`check:selfplay:fast` 与 `check:regression` 不漂移 | 中：涉及结算顺序，一批一类地做，配 A/B |
| P1c | 结算函数内的内联武将块。**已全部落地**：`damage.ts` 与 `legal-actions.ts` 的 `hasSkill` 归零（§6.33～§6.41），`dying.ts` 最后一处（劝封①的拥有性判断）见 §6.42，三个核心文件基线均为 0 | 每搬一块，核心文件里对应 `hasSkill` 判定消失且行为检查不变 | 中高：要把判定与副作用一起搬走，见 §6.2 / §6.8 |
| P2 | 解 3.2：新建 `skill-packs-load.ts` 把 48 个包各 import 一次，16 个文件的 601 行换成 1 行；`skill-packages.ts` 只留 `init*Skills` | 基线② 归零；`_skill-packages-check` 扩一条「只有 loader 与 index 可副作用导入技能包」 | 中：求值顺序敏感，需先跑全量检查与 20 局 `--fast` |
| P3 | 视需要再拆 `game-actions/index.ts`（105 出边、2,190 行） | 桶引用基线不增 | 高，放到最后，非必须 |

顺序不能颠倒：**P1 必须早于 P2**。核心还在直连技能包时，把注册收敛到 loader 只会让 `loader → 所有包 → damage → 包` 的环更短更硬；
先把核心的 20 条出口还掉，loader 才可能是单向的。

## 5. 明确不建议做的事

1. **按行数拆 `respond*` / `skill-*`**：这些文件大是因为它们是分派表（`respond-confirm-cases` 123 个导出、`skill-asks` 99 个），
   拆开只是把表切成几段，不会减少环。
2. **拆 `generals.ts`**：6,861 行里绝大部分是武将明细与技能文本；`ALL_SKILL_IDS` 等索引在模块求值时就地计算，
   拆成多文件要重排初始化顺序，收益只是减少合并冲突。
3. **动 AI 的 11 文件环**：`local-ai ↔ local-ai-play ↔ ai-draft ↔ ai-keep-context` 是编排与评估的分工，
   当前 AI 正在调参期；拆它必须配胜率 A/B，否则无法证明没退化。
4. **目录大搬家**（root 90 个文件按层分目录）：结构改动会与正在进行的技能批次冲突，等 P1/P2 落地后再议。

## 6. P0 已落地（2026-12-07，F-165）

`_import-guard-check.ts` 增加规则 D，两条基线按文件记账：

- 核心直连：`damage` 8 / `dying` 8（`legal-actions` 的 4 条已在 P1a 还清，按 0 条算），`from` 与 `import './x'` 两种写法都计；超一条即红。
- 重复注册：16 个文件的 601 行；`index.ts` 与 `skill-packages.ts` 是唯一合法加载点，基线外文件出现即红。
- 低于基线只提示「把基线调低」，不失败；因此 P1/P2 每还一笔，都要顺手把基线压到当前值。

反向验证：往 `damage.ts` 与 `skill-core.ts` 各注入一行 `import './brawl6-skills'`，两条断言分别 FAIL、退出码 1，还原后全绿。

## 6.1 P1a 已落地：`legal-actions` 的 4 条直连改成判据注册表（2026-12-07，F-166）

- 新增 `game-actions/legal-gates.ts`：只依赖 shared 类型，提供 `registerHandCardGate` / `handCardGateReason`
  与 `registerSlashConversion` / `slashConversionFor` 两组注册表。
- 四个技能包在模块求值时自行登记：狭策（`chengong-sp-skills`）、诱进（`brawl17-skills`）、顾曲（`brawl28-skills`）、
  无谋当【杀】（`brawl29-skills`）。
- `legal-actions` 不再认识任何武将，三个封锁判据仍留在原调用位置、按 id 取用，因此多条件同时成立时报错优先级不变。
- 断言：`_legal-check` 与四条技能检查（`_checks-brawl17` / `_checks-brawl28` / `_checks-brawl29` / `_checks-skills-11`）全绿；
  守卫基线从 20 条降到 16 条（`legal-actions` 已不再是受检的直连文件）。

## 6.2 P1b 的额外发现：`damage` / `dying` 不能照搬 P1a 的改法

这两个文件的 8 条 import 只是「露在表面的一层」，真正的问题是**结算函数内部内联了整段整段的武将判定**：

- `damage.ts`（2,656 行）里，峻攻、弘仪、天香、覆火、领戍、顽抗、忍戒……都以 `if (hasSkill(...))` 直接写在扣血函数里；
  外部导入的 11 个函数只是其中少数几段。只把这 11 个调用改成注册钩子，内联块仍认人，等于换了一层间接却没收窄耦合。
- 更麻烦的是顺序：这些调用点夹在内联块之间（例如 1546 潜龙 → 1548 放逐 → 1550 请君 → 1552 隐锋 → 1554 覆火 → 1569 还施），
  改成统一「伤害后效」列表就必须重排整段，顺序一变，结算结果可能跟着变。
- `dying.ts`（698 行）同理：不屈、陈情等内联块与 8 个导入调用交错。

因此 P1b 的正确做法不是「改 import」，而是**按锚点整段搬迁**：先把「扣血后」「濒死后」两个锚点上的内联块与外导调用一起列成清单，
按依赖顺序整段移进各自的技能模块，用 `registerDamageAftershock` 之类的有序注册表接回；每搬一段配一次 A/B 与回归。
这是一项多批次工程，不宜和 P1a 混在一个提交里。

## 6.3 P1b 第一段落地：`damage` 的「扣血后」外导调用

按 §6.2 的「按锚点整段搬迁」先取最小一段——扣血后夹在覆火之前、以及领戍之后的 5 个外导调用：

- 新注册表 `damage-aftershock.ts` 设两个锚点，`order` 显式排序：`afterHp`（潜龙 10 → 放逐 20 → 请君 30 → 隐锋 40）、
  `afterDamage`（还施 10）。两个锚点在 `damage.ts` 里落回原来的两处位置，因此与覆火 / 领戍 / 顽抗 / 忍戒的相对顺序不变。
- 条件随调用一起搬进 hook（潜龙 `amount > 0`、放逐 `amount > 0 && target.alive`），这样统一入口不会吞掉
  「0 伤害时仍调用请君 / 隐锋」的原行为。
- `damage.ts` 的 4 条技能包 import 删除，守卫基线 `damage` 8 → 4（核心直连 16 → 12）。
- 验证：五个相关检查片 + `tsc` 0；`check:selfplay:fast` 的 `hashAgg` 与改前同为 `44137645dc95bbde`；`check:regression` 退出码 0。

余下三段仍按同一方法推进：`damage` 剩余 4 条（brawl6 / brawl7 / caoren / brawl29）、内联块（覆火、领戍、顽抗、忍戒、
1582 起的流兵 / 覆阵 / 竭逐 / 烬灭）、`dying` 的 8 条。内联块要多一个「把 `hasSkill` 判定一起搬走」的动作，
不是本次这种纯调用搬家。

## 6.4 P1b 第二段：`damage` 最后 4 条直连清零

剩余四条不是「扣血之后」的触发，而是**结算中间要问的判定**，因此另立 `damage-hooks.ts`（只依赖 shared 类型）：

| 函数 | 原用途 | 注册点 |
|---|---|---|
| `yinfengDamageConverted` | 阴锋：这次伤害是否视为失去体力 | `registerDamageAsHpLoss` |
| `armorDisabledByWuqian` | 无前：目标防具是否失效 | `registerArmorIgnore` |
| `hongyiOwnerActive` | 弘仪：标记持有者是否仍在场且仍有技能 | `registerHongyiOwnerLookup`（单例，重复登记抛错） |

后效侧再扩两个锚点，锚点位置就是原调用行，因此与相邻内联块的先后不变：

- `afterDamageAny`（原 1838，无存活门槛，函数内部自判）：阴锋；
- `afterDamageAlive`（原 1854–1857，位于 `target.alive && target.hp > 0` 块内）：赏誉 10 → 才瑕(目标) 20 → 才瑕(来源) 30。

`damage.ts` 至此不再 import 任何技能包，守卫把它从 `CORE_SKILL_IMPORTS` 移出、改按 0 条受检，核心直连基线降到 8（只剩 `dying`）。

另：本轮开工时守卫先红了一项「`modes/Roguelike/roguelike-battle.ts` 引用 game-actions 桶」——那是同时间别处新加的一行
`performSkillJudge` 桶导入，与本次改动无关；已改为从 `game-actions/judge` 直接导入。

## 6.5 P1b 第三段：`dying` 的 8 条直连清零

`dying.ts` 的八个调用点分布在濒死 / 阵亡流程的不同阶段，且其中两处带短路语义，因此新立 `dying-hooks.ts`，
按阶段分锚点、锚点仍落在原调用行：

| 锚点 | 位置 | 登记 |
|---|---|---|
| `dyingStart` | 进濒死最前（原 60） | 龙烬（返回 true 即接管，中止后续） |
| `dyingAsk` | 求桃询问段（原 178） | 奋剑②（order 10） |
| `dyingTail` | 濒死询问收尾（原 295） | 遗计②（order 10） |
| `deathBeforeDiscard` | 阵亡弃牌前（原 632–634） | 行殇（曹婴）10 → 行殇（界曹丕）20 |
| `deathAfterDiscard` | 阵亡弃牌后（原 651） | 焚心（order 10） |
| `lostSkillCleanup` | 劝封失去弘仪处（原 373） | 弘仪标记清理 |
| `mingding`（单例） | 命定接管判定（原 442） | 张裕命定，返回 false 则中止 |

`dying.ts` 至此不再 import 任何技能包；加上前两段，`damage` / `dying` / `legal-actions` 三个核心结算文件的直连总数为 **0**。
守卫里的 `CORE_SKILL_IMPORTS` 基线表随之删除，三个文件统一按「0 条」受检——以后任何一条新增都会直接红。

另：本轮全量 `npm run check` 在 `_images-check` 处红了一项「原画目录只保留 webp」——`public/generals/ruanyu.png` 是 0:53 新增的

## 6.6 P1c 第一段：覆火 / 领戍 搬出 `damage.ts`

`damage` 的直连清零后，函数内部仍有 `if (hasSkill(...))` 的内联块。这一段先搬两处「结构最完整」的：

- **覆火（谋庞统）**：`damage.ts` 里原本有两段——① 造成伤害时「可改为火焰伤害」的询问（会 `return` 出本次结算）；
  ② 火焰伤害后双方各摸一张。现在整段进 `pangtong-skills.ts`：① 走新加的 `registerDamageNatureAsk`
  （条件、询问、`skipFuhuo` 恢复参数全在钩子内，返回 true 由 `damage` 直接返回），② 登记 `afterHp` order 50。
  响应处理仍在 `skill-response.ts`，连锁 / 涅槃 仍在 `card-play-tail.ts` / `skill-use.ts` / `dying.ts`。
- **领戍（谋淳于琼）**：原先 30 行实现（含 `SKILL_ACTIVATE_CONFIRM` 响应）直接写在 `damage.ts` 里；
  整段搬进 `chunyuqiong-mou-skills.ts`，伤害后触发改登记 `afterDamage` 的 order 5（来源）/ 7（受伤者），
  都排在还施 10 之前，与原顺序一致。

两个新包按仓库规则登记进 `skill-packages.ts` 的清单并在 `index.ts` 补副作用导入（`_skill-packages-check` 守护）。
`damage.ts` 现在已无 `pangtong_fuhuo` / `chunyuqiong_mou_lingshu` 字样。

验证：`_import-guard-check` 5/5（核心仍 0 条直连）；`_checks-skills-1b`（覆火）、`_checks-skills-4` / `_checks-skills-4b`（领戍）全绿。
本轮遇到两处**并行新增内容**挡住仓库级门禁，均与本次改动无关：
`checks/engine/_checks-brawl30.ts`、`checks/engine/_tmp-ruanyu.ts` 引用了不存在的 `BasicCardName.SLASH`（`tsc` 红）；
新武将族王沈【岸然】与界朱桓【平寇】在 seed 1004 互触发成死循环（`check:selfplay:fast` 60000 步 STUCK，日志见 `.batch/repro-1004.json`），
已用「临时停用本轮两个新包导入」复现同一循环（`.batch/repro-1004b.json`），确认与覆火 / 领戍搬迁无关；因此本轮的 `hashAgg` 基线不可比（将池已变）。

## 6.7 P1c 余下清单

- `damage.ts`：顽抗（写 `wankangSources`）、忍戒（加“忍”）、1582 起的流兵 / 覆阵 / 竭逐 / 烬灭等块。
- `dying.ts`：不屈、陈情等内联块。
- 这些块的共同点：判定与副作用混在一起、部分带 `hasSkill` 的获取技能（如 `pangtong_fuhuo` 可由劝封获得），
  搬动时要把「技能可能被临时获得」一并考虑，不能只在武将模块里判 `generalId`。

## 6.8 P1c 第二段：扣血后整段清空 + 不屈

这一段把「扣血之后」这条锚点链上剩下的武将逻辑全部搬走：

| 原块 | 新位置 | 锚点 |
|---|---|---|
| 顽抗（写 `wankangSources`） | `chunyuqiong-mou-skills.ts` | `afterDamage` order 15 |
| 忍戒（加“忍”） | 新包 `simayi-shen-skills.ts` | `afterDamage` order 20 |
| 覆阵（记录命中目标） | `brawl23-skills.ts` | 新锚点 `afterDamageCard` order 10 |
| 竭逐（记录命中目标） | `brawl24-skills.ts` | `afterDamageCard` order 20 |
| 烬灭（弃手牌至同数） | `skill-asks-b.ts`（SP许攸主实现所在文件） | `afterDamageCard` order 30 |
| 不屈（濒死翻“创”） | 新包 `zhoutai-skills.ts` | `dyingStart` order 20（龙烬 10 之后） |

- `damage-aftershock.ts` 新增 `afterDamageCard` 锚点（携带 `card`）：`damage` 仍负责「标记此牌造成过伤害」
  （`didDamage` 是跨技能的通用标记），其余三个技能各读自己的字段。
- `dying-hooks.ts` 的 `dyingStart` 改为带 `order`，保证不屈固定排在龙烬之后（模块加载顺序不再影响结果）。
- `damage.ts` 的扣血后段落现在只剩锚点调用；`dying.ts` 的濒死入口也只剩锚点调用，不屈整块移出。

验证：`_checks-skills-4`（顽抗/领戍）、`_checks-skills-2b`（忍戒）、`_checks-brawl23`（覆阵）、`_checks-brawl25`（竭逐）、
`_checks-skills-1` 与 `_checks-engine-rules`（烬灭）、`_checks-core`（不屈）、`_checks-engine-rules` 全绿；`_import-guard-check` 5/5。
`check:selfplay:fast` 仍被并行新增的族王沈【岸然】死循环挡住（见 §6.6 的归因），本轮无法给出新的 `hashAgg` 基线。

## 6.9 P1c 后半：`dying` 的四个濒死入队块

§6.7 里 `dying.ts` 的「濒死入队」四段（涅槃 / 顽抗 / 劝封 / 命定）一次搬完：

| 原块 | 新位置 | 登记顺序 |
|---|---|---|
| 涅槃（限定技，救活并回复至 3 点） | `pangtong-skills.ts` | 10 |
| 顽抗（每回合一次，回复 1 点并加“抗”） | `chunyuqiong-mou-skills.ts` | 20 |
| 劝封②（限定技，救活后结束本次濒死） | `brawl7-skills.ts` | 30 |
| 命定（限定技，已在队列则不重复） | `brawl18-skills.ts` | 40 |

- `dying-hooks.ts` 新增 `registerDyingQueueHook(order, fn)` / `runDyingQueueHooks(state, target)`：四个钩子各自 `unshift`，
  与原先「代码先后 = 队头先后」严格等价；`dying` 只剩一次调用。
- 每个钩子自带完整条件（`alive`、限定技是否已用、`isSkillSuppressedByWansha`、`wankangTurn`、命定去重），
  核心文件不再出现这四名武将的 `hasSkill`。
- 验证：`_checks-skills-1b`（涅槃）、`_checks-skills-4`（顽抗）、`_checks-skills-4b`（劝封）、`_checks-brawl18`（命定）全绿；
  `_import-guard-check` 5/5；`check:selfplay:fast` 20 局 `hashAgg=17233e5eb213e1f4`（与 §6.8 一致，搬迁未改变结果）；
  `check:regression` 退出码 0。
- §6.7 剩余项仍在：`damage.ts` 的 80 余处 `hasSkill` 内联判定与 `dying.ts` 的 20 余处，需按武将逐批建包。

## 6.10 P1c 第三段：`damage` 的「受伤后收尾」七段

这一段的边界很干净：从「牌生效、伤害日志已记」到 `triggerExpansionDamageHooks` 之前，中间那段全是武将逻辑。

| 原块 | 新位置 | order |
|---|---|---|
| 狭援（护甲被打空后的救援询问） | `yujin-mou-skills.ts` | 10 |
| 悲歌（受【杀】伤害后判定） | `caiwenji-jie-skills.ts` | 20 |
| 酒池（酒【杀】致伤后崩坏失效） | `dongzhuo-jie-skills.ts` | 30 |
| 耀武（红牌来源摸 / 否则自己摸） | `huaxiong-jie-skills.ts` | 40 |
| 推锋（按伤害值入队“锋”） | `litong-jie-skills.ts` | 50 |
| 狂骨（距离 1 以内才询问） | `weiyan-skills.ts` | 60 |
| 智迟（回合外免伤，濒死仍置位） | `chengong-skills.ts` | 70 |

- 新锚点 `afterDamageSettled`，上下文补 `fromSlash` / `fromDuel` / `armorBroken`：
  「决斗的虚拟【决斗】没有实体卡 id」与「护甲被打空」这两个判据原先读的是结算函数的局部变量，必须随上下文传入，
  否则耀武会在决斗伤害上整段跳过、狭援永远不触发。
- 断言补强：`_checks-core.ts` 新增酒池 / 狂骨 / 智迟三条（前两条此前没有任何断言），
  酒池查 `banghuaiDisabledTurn`、狂骨查入队类型、智迟查「回合外置位 + 自己回合不置位」。
- 验证：`_import-guard-check` 5/5、`_checks-core`、`_checks-engine-rules`、`_checks-skills-1b`、`_checks-litong-jie`、
  `_skill-packages-check` 全绿；`check:selfplay:fast` 20 局 `hashAgg=75716e178b89be84`，连跑两次一致。
- 基线变化说明：本轮 `hashAgg` 与 §6.9 的 `17233e5eb213e1f4` 不同，是并行改动在 12:10–12:12 修掉了
  【岸然】↔【平寇】死循环（`pending-context.ts`、`brawl20-skills.ts`），seed 1004 从 STUCK 变为 307 步正常结束；
  不是本次搬迁造成，判断搬迁无影响靠的是「连跑两次同哈希 + 七段各自的断言」。

## 6.11 P1c 第四段：`dying` 的阵亡 push 型询问

`handleDeath` 里「其他角色可发动」的三段是同一形状：遍历全场找持技者 → 组装 `context` → `push` 到队尾。

| 原块 | 新位置 | order |
|---|---|---|
| 送丧（限定技：回复体力并获【展骥】） | `pangtong-sp-skills.ts` | 10 |
| 托孤（令阵亡者选一个技能给自己） | `caoshuang-skills.ts` | 20 |
| 劝封①（失去【弘仪】换阵亡者技能） | `brawl7-skills.ts` | 30 |

- 新锚点 `deathAsk`（钩子自行 `push`，与原「按顺序追加到队尾」等价），调用点仍在断肠、追忆之后。
- 这一段的坑不在顺序，而在条件：劝封在「拿不到任何技能、但仍持有【弘仪】」时依然可发动；
  托孤的候选要排除限定技与觉醒技。两条都原样搬进钩子，`_checks-skills-4b` 覆盖。
- 验证：`_import-guard-check` 5/5、`_checks-skills-1`、`_checks-skills-4b`、`_checks-core`、`_skill-packages-check` 全绿；
  `check:selfplay:fast` `hashAgg=75716e178b89be84` 与 §6.10 **完全一致**——同一并行基线下可直接证明行为未变；
  `check:regression` 六场景失误计数全 0。
- 剩余：`dying` 的 16 处内联（赍志 / 还阴 / 仁心 / 补益 / 断肠 / 追忆 / 绝烈 / 仇决…）与 `damage` 的 85 处。

## 6.12 P1c 第五段：存活且未濒死段的尾部五块

这一段位置很关键：`if (target.alive && target.hp > 0)` 里，流矢、刚烈、解围之后还剩五块连续内联。

| 原块 | 新位置 | order |
|---|---|---|
| 忘隙（李典 / 界李典） | `lidian-skills.ts` | 10 |
| 点虎（黄权） | `huangquan-skills.ts` | 20 |
| 智愚（荀攸 / 界荀攸） | `xunyou-skills.ts` | 30 |
| 推锋（李通 / 界李通，受伤侧） | `litong-skills.ts` | 40 |
| 引兵（祖茂） | `zumao-skills.ts` | 50 |

- 锚点 `afterDamageAliveTail` 插在**解围之后**，所以流矢 / 刚烈 / 解围仍是「先于锚点」，与原来的先后一致；
  这也是为什么没有并进 `afterDamageAlive`（那个锚点在矜谨之前，位置不同）。
- `litong-jie-skills.ts` 改名 `litong-skills.ts`：同一个武将的造成侧与受伤侧放一起，避免「李通」与「界李通」两个包互不认识。

### 搬迁时的一条教训：不要给 0 点伤害补门槛

习惯上「伤害后效」都写 `amount > 0`，但这一段里忘隙 / 推锋 / 引兵在原内联代码中**没有**这个门槛
（0 点伤害照常询问，推锋还会用 `Math.max(1, amount)` 问一次）。补上门槛后 `hashAgg` 变了，
但去掉门槛也没恢复——真正的基线变化来自同期并行改动（`local-ai.ts`、`generals.ts`）。

判定办法记在这里，后续搬 `damage` 前段时直接复用：把原内联块临时放回、同时屏蔽新锚点，
若哈希与挂钩点启用时相同，就说明搬迁等价、差异另有来源。这次两组都是 `07048ab1430717f7`。

- 验证：`_import-guard-check` 5/5、`_checks-lidian`、`_checks-litong-jie`、`_checks-skills-1`、`_checks-skills-2`、
  `_checks-skills-4`、`_checks-core`、`_skill-packages-check` 全绿；`check:selfplay:fast` `07048ab1430717f7`；
  `check:regression` 六场景失误计数全 0。

## 6.13 P1c 第六段：存活且未濒死段的询问三块

评鉴之后、遗计之前这段是三块同构的「每受 1 点伤害问一次」：

| 原块 | 新位置 | order |
|---|---|---|
| 反馈（司马懿 / 界司马懿【藏器】） | `simayi-skills.ts` | 10 |
| 遗计（郭嘉 / 界郭嘉 / 谋郭嘉） | `guojia-skills.ts` | 20 |
| 流矢（曹性） | `caoxing-skills.ts` | 30 |

- 锚点 `afterDamageAliveAsk` 插在评鉴之后：评鉴是「受伤时机技能失效」的清理，必须仍先于这三块。
- 判据照原样：反馈要来源区域有牌、遗计要牌堆非空；三块在 `amount` 为 0 时都只写日志、不入队——
  这个「写日志但不询问」的细节是从原代码照抄的，不要统一成 `amount > 0` 提前返回（§6.12 已记录踩坑）。
- 验证：`_import-guard-check` 5/5、`_checks-skills-2`（反馈）、`_checks-brawl27`（谋郭嘉遗计）、`_checks-skills-1b`、
  `_checks-core`（流矢）、`_checks-skills-4`、`_checks-engine-rules`、`_skill-packages-check` 全绿；
  `check:selfplay:fast` `hashAgg=07048ab1430717f7`，与 §6.12 基线一致。
- 剩余：`damage` 的 71 处内联与 `dying` 的 16 处。

## 6.14 P1c 第七段：造成或受到伤害后段

这一段与伤害方向无关（造成或受到都算），所以原代码把它摆在「存活且未濒死段」之外，用一个
`if (amount > 0 && target.alive)` 包住五块：

| 原块 | 新位置 | 锚点 / order |
|---|---|---|
| 恩怨（界法正，`fazheng_enyuan` 基 id） | `fazheng-skills.ts` | `afterDamageBoth` 10 |
| 权计（界钟会） | `zhonghui-skills.ts` | `afterDamageBoth` 20 |
| 称象（界曹冲） | `caochong-skills.ts` | `afterDamageBoth` 30 |
| 恢拓（界曹叡） | `caorui-skills.ts` | `afterDamageBoth` 40 |
| 明鉴·恢拓（界曹叡） | `caorui-skills.ts` | `afterDamageBoth` 50 |
| 邀名（界全琮） | `quancong-skills.ts` | `afterDamageBothTail` 10 |

为什么是两个锚点而不是一个：`伤逝`（`maybeShangshi`）是 `damage.ts` 的模块级 helper，夹在明鉴与邀名之间；
合成一个锚点会把邀名提到伤逝之前，属于顺序改动。等伤逝也归位后再合并。

两个易踩的细节：

- **明鉴的标记清除先于存活判断**。原代码是 `const mjOwner = …; attacker.mingjianHuituoOwner = undefined;`
  然后才 `if (mjOwner?.alive && …)`。受让者已阵亡时这次标记同样要作废，不能写成「先判存活再清标记」。
- **夹具没有 `turnSerial`**。`邀名` 的 `yaomingTurn === state.turnSerial` 在夹具里会变成
  `undefined === undefined` 而整段跳过；写断言时要先给夹具一个 `turnSerial`。这不是搬迁引入的行为变化，
  原内联块在同一个夹具上同样会跳过。

新增断言（`_checks-core.ts` 末尾「造成或受到伤害后锚点」）：恩怨、权计、称象、恢拓、邀名各自仍入队，
外加邀名「同回合第二次受伤不再询问」。这五个技能除恢拓外此前都没有行为断言。

验证：`_checks-core`、`_checks-skills-4b`、`_checks-engine-rules`、`_import-guard-check`、`_skill-packages-check` 全绿；
`check:selfplay:fast` `hashAgg=07048ab1430717f7`，与 §6.13 基线一致。

- 剩余：`damage` 的 65 处内联（2175 行）与 `dying` 的 16 处。

## 6.15 P1c 第八段：阵亡结算五块

`handleDeath` 里与“谁杀了谁”相关的五块按位置拆成四个锚点，顺序与原书写一致：

| 原块 | 位置 | 新位置 | 锚点 / order |
|---|---|---|---|
| 连破（神司马懿） | `recordKill` 之后 | `simayi-shen-skills.ts` | `deathRecorded` 10 |
| 断肠（界蔡文姬） | 阵亡询问之前 | `caiwenji-jie-skills.ts` | `deathSelfAsk` 10 |
| 追忆（界步练师） | 阵亡询问之前 | `bulianshi-skills.ts` | `deathSelfAsk` 20 |
| 绝烈（闪孙坚） | 阵亡询问之后 | `sunjian-shan-skills.ts` | `deathKillerAfterAsk` 10 |
| 仇决（文鸯） | 回合击杀/死亡计数之后 | `wenyang-skills.ts` | `deathKillerReward` 10 |

两个 killer 锚点分开的原因：它们之间还夹着燃己（`attacker.noRecoverUntilKill`）与戚乱/死亡计数两块内联，
合成一个锚点会跨过这两块。

断肠与追忆要用 `dying.ts` 私有的 `askChooseTarget` / `askSkill`，以及 `duanchangSkillOptions`
（`damage.ts` 仍在 re-export 它）。做法是把三者放进 `deathSelfAsk` 的 ctx，由 `dying.ts` 在调用时注入；
**不要**让技能包去 import `dying.ts`，那会成为环形依赖，也会被 import-guard 拦下。

断言里踩到的一个坑：统率模式下杀害边锋有击杀奖励 2 张，所以杀死角色后击杀者手牌增量是「仇决 2 + 奖励 2」。
只按仇决的 +2 写断言会红；断言要写明来源。

- 剩余：`damage` 的 65 处内联与 `dying` 的 11 处（赍志×2 / 还阴 / 完杀×3 / 仁心 / 补益 / 弘仪）。

## 6.16 P1c 第九段：濒死入口三块

`enterDyingState` 开头这三块的位置都很靠前，且各有不同形态，所以用了三种挂载点：

| 原块 | 形态 | 挂载点 | 技能包 |
|---|---|---|---|
| 赍志（SP荀彧） | 回血 + 脱离濒死则中止整段濒死 | `dyingEntry` 10（返回 true 即中止） | `xunyu-sp-skills.ts` |
| 还阴（族荀采） | 纯副作用（摸至四张） | `dyingEntry` 20 | `xuncai-zu-skills.ts` |
| 赍志（救援过滤） | 谓词：其他角色不能对其使用【桃】 | `dyingSoloRescue` 10 | `xunyu-sp-skills.ts` |
| 完杀（贾诩 / 神司马懿） | 计算型：产出 `wanshaOwner` 供 `askOrder` 过滤 | `dyingWansha` 解析器 10 / 20 | `jiaxu-skills.ts` / `simayi-shen-skills.ts` |

设计要点：

- **短路语义要保留**。赍志回血后体力回到 0 以上时，整个濒死流程直接结束（不写求桃、不入队询问）；
  做成 `dyingEntry` 的布尔返回值，而不是普通的 `void` 钩子。
- **计算型内联要设计成解析器**。完杀的产物被后面的循环使用，`void` 钩子表达不了；
  解析器按 order 依次尝试、命中即停，正好复刻原代码 `hasSkill(贾诩) || (hasSkill(神司马) && 忍>0)` 的短路。
  “拥有普通【完杀】时不消耗忍”这条隐式规则也就落在 order 上（10 命中即停，20 根本不会跑）。
- **依赖注入不要穿透技能包**。还阴用的 `drawForGeneral` 来自 `damage.ts`、由 `dying.ts` 注入；
  放进 `dyingEntry` 的 ctx 传过去，技能包就仍然只依赖 `dying-hooks.ts`。

验证：`_checks-core`（新 5 条断言）、`skills-2b` / `1b` / `4b`、`_checks-brawl13`、`import-guard`、`skill-packages` 全绿。

**这批的自对弈门禁没过，原因在并行改动**：

- `check:selfplay:fast` 的 4 次拒绝都是 seed=1000 的谋周瑜【醉锋】`SKILL_PICK_CARD`
  （“请展示其一张手牌”）。处理函数在 `brawl28-skills.ts`（09:53），本批未动；
  该技能的 AI 分支 `ai-respond-branches.ts` 17:03、`local-ai.ts` 17:04 被并行改过。
- `hashAgg` 也从 `07048ab1430717f7` 变成 `cb9dfc56776a7c40`，胜负 11:9 → 10:10。
- `_checks-engine-rules` 另有一条并行红：`zhongyan_zu_guangu` 缺转换技形态映射（`conversion-skill.ts` 17:14 新增族终岩）。

结论：本批不能靠 `hashAgg` 证明等价，只能用新增断言 + `check:regression` 兜住；等并行那批收尾后要重跑一次 selfplay 复核。

- 剩余：`damage` 的 65 处内联与 `dying` 的 4 处（仁心 / 补益 / 弘仪×2）。

## 6.17 P1c 第十段：濒死救援与劝封前失去技能

`dying.ts` 升最后一个业务判断：

| 原块 | 位置 | 挂载点 | 技能包 |
|---|---|---|---|
| 仁心（界曹冲） | 保族之前 | `dyingRescueAsk` 10 | `caochong-skills.ts` |
| 补益（界吴国太） | 保族之后 | `dyingRescueAskTail` 10 | `wuguotai-skills.ts` |
| 弘仪（羊徽瑜） | 劝封①结算开头 | `quanfengLoss` 10 | `yanghuiyu-skills.ts` |

仍是「保族（`maybeBaozu`）夹在中间」的老问题：两段而不是一段，等保族也归位后再合并。

**补益这次做了对照实验**：该局（seed=1017）阵容里有界吴国太，正好覆盖补益的入队路径。
把补益临时按原样内联回 `dying.ts`、屏蔽新锚点跑一次 `repro`，得到 `hash=8c0734ac7cf26638`；
还原成锚点后再跑仍是 `8c0734ac7cf26638`。对照代码已删净。

至此 `dying.ts` 只剩下 1 处 `hasSkill`：获得阵亡者技能时排除“自己已有”的那条通用判断——
那不是某个武将的专属逻辑，不需要搬家。

`check:selfplay:fast` 仍是红的：4 次拒绝全部来自 seed=1000 的谋周瑜【醉锋】（并行改动），
`hashAgg` 与上一批逐局对比 18/20 相同，变动的 2 局里 1017 已由上面的对照实验证明与本批无关。

- 剩余：`damage` 的 65 处内联；`dying` 已完成搬迁。

## 6.18 顺手修掉那个 `rejected=4`

P1c 后几批一直有一条红的 `check:selfplay:fast`。查下来与搬迁无关，是醉锋的选牌询问：

```
respond: 请展示其一张手牌     ← 第一次被拒
respond: 当前没有待响应的事件  ← 第二次被拒
```

两个根因叠加：

1. **处理器先出队再校验**。`shift()` 写在 `if (!picked)` 之前，AI 交一次无效牌就把询问吞掉了。
   现在改成“校验通过才 shift”；目标已阵亡 / 无手牌的自动结算分支保持原样。
2. **AI 用错了手牌池**。通用分支算的是 `self.hand ∩ candidateCardIds`，而醉锋的候选来自**目标**手牌，
   交集恒为空 → payload 没有 `cardIds` → 必然第一次就无效。
   新增专属分支：从 `zuifengTargetIndex` 指向的目标手里挑，优先挑与 `zuifengSuit` 同花色的那张
   （能稳定打出 1 点火焰伤害）。

结果：`rejected 4 → 0`，`hashAgg` 变成 `0f83854cb75a866b`——seed=1000 的轨迹因此改变，
因为以前那次询问是被“跳过”的，现在正常展示了牌。

两条断言都写成“旧代码必失败”的形式：无效牌不吞询问、AI 能从目标手牌里挑出合法牌（旧代码 `cardIds` 为空）。

## 6.19 P1c 第十一段：`afterDamageCard` 之后的四块

`afterDamageCard` 锚点只负责标记「此牌造成过伤害」，它后面这一区段原本是：

```
抚蛮 → 御策 → 评荐(helper) → 死志(helper) → 辟田 → 酒诗(helper) → 穿屋
```

四块待搬，但被三个仍在 `damage.ts` 的模块级 helper（`maybePingjian` 走 `xushao_pingjian`、
`sizhiAskHook`、`askJiushiAfterDamage`）从中间隔开。一个锚点装不下：装进同一个锚点就等于把
辟田、穿屋提到 helper 之前。所以按“隔断”切三段：

- `afterDamageCardPost`（锚点就在原 `afterDamageCard` 之后）：抚蛮 10 → 御策 20；
- `afterDamagePitian`：辟田 10，调用点仍在评荐 / 死志之后；
- `afterDamageChuanwu`：穿屋 10，调用点仍在酒诗之后。

归位：抚蛮 → `mazhong-skills.ts`、御策 → `manchong-skills.ts`、辟田 → `zhenghun-skills.ts`、
穿屋 → `zhanghua-skills.ts`，四个都是新包，登记进 `skill-packages.ts` 与 `index.ts`。
顺手清掉 `damage.ts` 里因此不再使用的 `cardKeepValue`、`getGeneralById` 导入
（`cardCategoryLabel` 仍被文件尾的 re-export 使用，保留）。

`_checks-core.ts` 新增 8 条断言（御策询问落点 / 辟田累计 / 穿屋失技能并摸牌 / 抚蛮给标记持有者补牌），
门禁：`tsc -b` 干净、`_checks-core` 全绿、`_import-guard-check` 与 `skill-packages` 通过、
`check:selfplay:fast` 20 局 `rejected=0`、`hashAgg=0f83854cb75a866b`（与 F-194 后基线一致，
说明本批是纯搬家）、`check:regression` 六场景 mistakes 全 0。

坑：`build(warm, cool, seed)` 里 warm 落在 `generals[3..5]`、cool 落在 `generals[0..2]`，
第一批断言就把武将放反了，四条“测试武将持有 X”全报 `caocao`——夹具方向先写成断言再搬，能省一次返工。

## 6.20 P1c 第十二段：存活未濒死段的伤害牌询问

「存活且未濒死」段里，`分敌`（闪朱儁）之后连着三块：先著（闪张郃）、利驭（界吕布）、奸雄（曹操 / 界曹操）。
它们是连续的三块，没有 helper 夹在中间，所以合成一个锚点 `afterDamageAliveCard`（order 10 / 20 / 30）。

先著这块本身没有 `hasSkill` 判定——能不能发动由 `xianzhuSlashId` / `xianzhuDiscardCardId` 两个标记决定，
所以搬到 `zhanghe-shan-skills.ts` 后仍然只按标记入队，不做技能判定。奸雄并入 `brawl4-skills.ts`，
因为曹婴【凌人】授予的临时奸雄也在那里，同一处看得到两种来源。

判等这次费了点劲，值得记一笔：`hashAgg` 从 `0f83854cb75a866b` 变成 `9b74d72328d59832`，
逐局对比只有 seed=1013 与 1017 漂移。把三段内联临时还原、三个钩子临时停用后**用批次口径**再跑，
旧内联版同样得到 `9b74d72328d59832`——与新写法逐位相同，说明漂移来自并行改动，不是搬家引入的：

- seed=1013 的阵容里有孟获，而 `brawl31-skills.ts`（乱斗池第十一批）在 20:05 被他人改写；
- `local-ai-play.ts`（20:03）、`pending-context.ts`（20:04）、`ai-respond-targets.ts`（20:06）也在同一窗口被改。

另外踩到一个入口差异：单局 `repro`（`_batch-game.ts`）与批量 `check:selfplay:fast`（`_selfplay.ts`）
对同一 seed 给出的 `hash` 不是一回事（seed=1017 单局复跑新旧写法同为 `8ee194f6d90d18c8`，
批次里却是 `a63724a3` → `9b7e559d`），所以判等只能同入口对比，不能拿单局 hash 去解释批量 `hashAgg`。

## 6.21 P1c 第十三段：注入型 helper（潜龙 / 刚烈）

`damage.ts` 里还剩一类不是「内联块」而是「模块级 helper」的东西：它们只负责发询问，但既在存活段被直接调用，
又被当成依赖塞进 `initDamageTriggers({...})` 给 `damage-triggers.ts` 复用。本批搬掉两个：

| helper | 归位 | 接回方式 |
|---|---|---|
| `queueQianlongPrompt`（曹髦·潜龙） | `caomao-skills.ts` | `afterDamageAliveCard` order 40（奸雄 30 之后） |
| `queueGangliePrompts`（夏侯惇四版·刚烈） | `xiahoudun-skills.ts` | `afterDamageAliveAsk` order 40（流矢 30 之后、解围之前） |

两个函数仍然 export，因为 `damage-triggers.ts` 的受伤管线还有一处同名调用——那边不是核心结算文件，
可以直接 import 技能包。`damage.ts` 侧因此把 `initDamageTriggers` 的注入参数从 7 项缩到 5 项
（`queueGangliePrompts` / `queueQianlongPrompt` 退出注入面），并同步摘掉文件尾 re-export 表里的两个名字
与 `respond-confirm-cases.ts` 的未用导入。

**`hashAgg` 今天不能用了**，这件事得单独记：本批两次相邻运行得到的 `hashAgg` 是
`9fabe7432d2cdfc3` 与 `e41859de75ec1de0`，两次之间我只改了一行注释。原因是并行改动：
`generals.ts` 把「第十三批 袁绍 / 公孙瓒 / 袁术」并入乱斗池，阵容重抽使 20/20 局全变；
紧接着 `card-use-intercept.ts`（21:08）、`position-roles.ts`（21:08）、`brawl34-skills.ts`（21:11）
又被改写，1003 与 1008 两局再变。在这种节奏下，搬家类改动只能靠断言与 `check:regression` 把关，
不要再花时间做 hash 对照。

## 6.22 P1c 第十四段：三个「只发询问」的 helper（慨公 / 解围 / 矜谨）

延续 §6.21 的思路，把 `damage.ts` 里最后三个纯询问型 helper 搬走。它们的差别在于接回方式：

| helper | 归位 | 接回方式 |
|---|---|---|
| `triggerKaigong`（骥李典·慨公） | `lidian-skills.ts`（导出） | `damage-triggers.ts` 受伤管线直接 import |
| `queueCaorenMouJieweiPrompt`（谋曹仁·解围） | `caoren-skills.ts` | `afterDamageAliveAsk` order 50（刚烈 40 之后） |
| `maybeQinlangSpJinjin`（SP秦朗·矜谨） | 新包 `qinlang-sp-skills.ts` | 两个新锚点：`afterDamageAliveJinjin`（勤励之后、赏誉之前）与 `afterDamageAliveJinjinSource`（`afterDamageAlive` 之后、擅专之前） |

矜谨为什么必须开两个新锚点：它原来在存活段里被调用 **两次**，一次以受伤者为拥有者、
另一次在 `afterDamageAlive`（赏誉 / 才瑕）之后反过来问来源。两处位置都被既有锚点夹在中间，
既不能合并成一次，也不能塞进 `afterDamageAliveAliveCard` 或 `AliveAsk`——那样会跨过赏誉 / 才瑕、
甚至跨过擅专与分敌，队列里的询问顺序会变。所以按「块的语义位置」各切一个新 stage，
`order` 都给 10（该 stage 目前只有矜谨一个订阅者）。

慨公则不需要锚点：它唯一的消费者是 `damage-triggers.ts`，那个文件不是核心三文件，
可以直接 import 技能包（§6.21 已经这样处理潜龙 / 刚烈）。于是 `initDamageTriggers` 的注入面
从 5 项缩到 4 项（`askChooseTarget` / `askSkill` / `drawForGeneral` / `loseHp`），
`damage.ts` 文件尾的 re-export 表也摘掉了 `triggerKaigong`。

**夹具方向踩坑（再犯一次 §6.15 第⑥条的镜像）**：新写断言时把「被测武将」放进了 `build()` 的
第二个数组，结果 `generals[3]` 拿到的还是 `caocao`，8 条断言全红。`build(warm, cool, seed)`
里 **第一组** 落在 `generals[3..5]`，第二组在 `generals[0..2]`——原来记的是「断言放反会全报 caocao」，
这次是「夹具放反也全报 caocao」，同一症状两种成因，看输出先确认是哪一种。

**慨公的第二个坑**：`triggerKaigong` 在双方手牌都为空时直接 return（原实现如此，不是新加的门槛），
夹具里必须给技能拥有者与对面各塞至少一张手牌，否则 `options.length === 0` 静默跳过。

## 6.23 P1c 第十五段：核心原语里的武将逻辑（矢北 / 诈降）

前一段搬的是「只发询问」的 helper，这一段的两条不是——它们寄生在核心原语的不同阶段上，
所以得先给核心补钩子，技能才能搬走：

| 技能 | 寄生位置 | 补的钩子 |
|---|---|---|
| 矢北（沮授） | `dealDamage` 的「`damageTakenThisTurn` 累加之前」 | 新锚点 `beforeDamageTakenAccrual` + ctx 出参 `dyingQueued` |
| 诈降（界黄盖） | 核心原语 `loseHp` 内部 | 新注册表 `hp-lost-hooks.ts`（`registerHpLostHook` / `runHpLostHooks`） |

矢北的难点不是搬迁而是**它有个副作用要回传给核心**：矢北的「失去 1 点体力」有可能把沮授打进濒死，
而 `loseHp` 内部已经入队了濒死询问，`dealDamage` 末尾必须跳过第二次入队。原来靠局部变量
`dyingHandledByShibei` + 内联的 `if (target.hp <= 0)` 接住。搬到包里以后，这个信息只能从锚点回传，
所以给 `DamageAftershockCtx` 加了一个**出参** `dyingQueued`：钩子入队后置 true，核心读它赋值，
其余订阅者不写就是 undefined。这是本目录第一次用「出参」而不是纯通知——写新钩子时注意别踩
（`ctx` 是共享对象，写字段会影响同一次调用的其他订阅者）。

诈降的关键是时序：它在 `loseHp` 里跑在「体力已扣、日志已写、`notifyHpChanged` 之后」、
濒死判定之前。若此时 `hp <= 0` 不能直接摸牌（濒死优先），原来就 push 一条
`huanggai_zhaxiang_draw` 自动执行询问把摸牌排到濒死之后。搬进钩子后这段逻辑逐字保留，
钩子签名只多一个用不到的 `amount`。

顺带记一次**编号再次撞车**：本批写档时 F-198 已被并行作者「振翼取牌询问」占用，
F-199 被「乱斗池第十三批」占用，于是上一批（§6.22）由 F-198 改记 F-200、本批记 F-201。
以后写档前除了取当前最大值，还要扫一眼全表有没有其他人刚插进来的同号条目。

## 6.24 P1c 第十六段：擅专 / 分敌（helper 与响应处理器成对搬）

这两种是「带响应处理器」的武将逻辑，搬法与纯询问不同：要连 `registerSkillResponse` 一起搬，
否则确认后的落点仍在核心文件里。

| 技能 | 归位 | 接回方式 |
|---|---|---|
| 擅专（曹爽）：helper + `confirmCaoshuangShanzhuan` | `caoshuang-skills.ts` | `afterDamageAliveShanzhuan` order 10 |
| 分敌（闪朱儁） | 新包 `zhujun-shan-skills.ts` | 同一锚点 order 20 |

位置在原地是「矜谨·来源侧之后、`afterDamageAliveCard` 之前」，而原代码里擅专在
`if (attacker && attacker !== target && attacker.alive)` 之内、分敌在 if 之外。
本批把**两个调用合成一次锚点调用并放到 if 之外**，理由是擅专钩子自带三个同款判定
（`!attacker || attacker === target || !attacker.alive` 直接 return），而分敌本来就在 if 外；
`if` 里如今只剩矜谨·来源侧。改这类「条件块里的调用」时，先把 if 的条件逐条与 helper 内部
判定比对，确认没有只存在于 if 里的约束，再合并——否则会在无来源伤害上多跑一次。

**本批遇到一次并行失败**：`check:selfplay:fast` 第一次跑出 `failures=1`，
seed=1004 卡死，日志尾部全是【族王沈】【岸然】「可发动【岸然】（第4次）」的无限重复。
该局阵容里没有曹爽与朱儁，本批新增的钩子只按技能 id 命中，不可能参与这个循环；
同一时间窗内 `brawl35-skills.ts`（22:30）与 `card-play.ts`（22:25）被并行改写。
保留复现命令与现场（`.batch/repro-1004b.json`），交由该技能作者处理；重跑一批 20 局为 `failures=0`。
这也说明：**自对弈快检的失败要先看阵容与日志尾部，别先怀疑自己搬的块**。

## 6.25 P1c 第十七段：清俭 / 倾袭（核心文件里的最后两条）

清俭与倾袭是 `damage.ts` 里最后的两个武将函数，但它们的「寄生方式」与前面几段都不同：

| 技能 | 原来住在哪 | 搬走后的接法 |
|---|---|---|
| 清俭（界夏侯惇） | `drawForGeneral` 内部一处 + 三个文件显式调用 | 新增「获得牌后」钩子；三个文件改为从 `xiahoudun-skills` import |
| 倾袭（界曹休） | 定义在 `damage.ts`、导出 | 定义搬去 `caoxiu-skills.ts`，`card-play*.ts` 直接 import（本来就没在核心调用） |

清俭的关键是**落点**：`drawForGeneral` 里 `runDrawDoneHooks`（雄望 / 倾鼎统计）之后还有一步
「本回合获得牌数累加」才轮到清俭。若直接塞进已有的 `doneHooks`，清俭会跑到累加之前，摸到的牌
不计入 `gainedCardsThisTurn`。所以 `draw-event-hooks.ts` 里另开了一张 `gainedHooks` 表，
`runDrawGainedHooks` 就插在原调用行——钩子与原实现逐字一致，只是调用方从内联换成了注册。

倾袭反过来提醒一件事：**不要按「函数定义在哪个文件」判断归属**，要看它被谁调用。
它定义在核心文件里、被核心 re-export，但两个调用点都在 `card-play.ts` / `card-play-tricks.ts`，
所以这次不需要新锚点，非核心文件直接从包里 import 就行。

两个包的响应处理（`qingjian` 的确认、`caoxiu_jie_qingxi_use` 的选项）本来就不在核心，未动。

## 6.26 P2：技能包副作用导入收敛到一个 loader

P1c 把武将逻辑搬进了各自的包，但也留下第二种债：**每个核心文件都各自把几十个包 import 一遍**。
十五个文件里累计 601 行纯副作用导入（`skill-asks*.ts` / `skill-hooks.ts` / `skill-response.ts` 各 48 行，
`skill-resolve.ts` / `skill-use.ts` 47 行，四个 `respond*.ts` 43 行，`skill-core.ts` 40 行，
三个 `card-play*.ts` 31 行，`respond-confirm-cases.ts` 9 行），另 `local-ai-play-candidates.ts` 1 行。
这些行的唯一作用是「某个包被求值一次、完成 `registerSkillHandler`」，加一个新包就要在一堆文件里找位置，
漏一处就是「技能永远不触发」。

改法：

- 新建 `game-actions/skill-packs-load.ts`，把这十五个文件的包并集（43 个）按字母序 import 一次。
  文件头注释写明：**这里列的顺序即求值顺序**，新包只往这里加。
- 十五个文件各自在原第一处包导入的位置换成 `import './skill-packs-load'`，其余包行整段删除；
  `local-ai-play-candidates.ts` 那一条也改指 loader。
- `_import-guard-check.ts`：`PACK_SIDE_IMPORT_ALLOWED` 清空（基线归零），`PACK_LOADERS` 收成
  `index.ts` + `skill-packs-load.ts` 两个。
- `_skill-packages-check.ts` 补三条：技能包只允许 loader 与 `index.ts` 侧载（扫 `src` 全目录）、
  loader 里列的包都有对应文件、每个包都能被 loader / index / `skill-packages` 三者之一加载到（防孤儿包）。

收敛后的形态是**两层**：`skill-packs-load.ts` 管「核心文件共用的那 43 个」，`index.ts` 仍直载其余
七十余个（其中多数带 `init*Skills`，按 `skill-packages.ts` 清单驱动）。这与体检文档 §4 的「48 个包都在一处」
有差距，但好处是 loader 的内容可以跟「核心文件的真实依赖」对齐——`index.ts` 里那些包本来就只服务启动初始化。

踩到的两个点：

1. 守卫里比较路径时用的是「相对 `src` 的路径」，写成 `game-actions/index.ts` 会永远不匹配，
   必须写 `engine/game-actions/index.ts`；症状是检查把 `index.ts` 自己也报成违规。
2. 包清单的唯一性不能靠「新包记得加」：`caoxiu-skills.ts` 没有 `init`、没有副作用注册，一度被从
   `skill-packages.ts` 摘掉，结果 `_skill-packages-check` 的第 1/3 条红——清单要求每个 `*-skills.ts`
   都在清单且被 `index.ts` 引用。现已在清单里。

验证：`tsc -b` 无输出；`_checks-core` 全绿；`skill-packages` / `_import-guard-check` 通过；
`check:selfplay:fast` 同批种子重跑 `failures=0` `rejected=0`；`check:regression` 六场景 `mistakes` 全 0。
剩下未过的 `_checks-ai-b` 项都是并行作者当轮新加的乱斗池武将（未登记、定位表 / 布阵表缺口）与其 AI 侧
新断言，与 loader 无关。

## 6.27 P1c 第十八段：结算前段的四个「防止 / 改判」块

前十七段处理的都是「受伤之后 / 濒死 / 阵亡」的段，位置都在一笔伤害**结算完**之后，可以用一条时间线串起来。
这一段不同：四处卡在 `dealDamage` 的**结算前段**，而且中间夹着通用逻辑——

```
武烈（移「烈」标记）
绝情（界张春华）→ 视为失去体力
阴锋（曹仁，通用标记判定）
利熏①（李肃）→ 防止并获得「珠」
制蛮（马谡）→ 询问「防止并获牌」
倾袭（曹休）→ 询问「弃牌或伤害+1」
怀橘（陆绩，通用标记判定）
链祸 / 骄恣 / 畜鸣（伤害值修正）
```

所以不能用一条总钩子。`damage-prevent-hooks.ts` 的做法是**按结算位置开 stage**：
`jueqing` / `lixun` / `zhiman` / `qingxi` 各一张表，核心在四个原位置各跑一次
`runDamagePreventHooks(stage, ctx)`。钩子返回 `true` 就是「这次伤害我处理完了」，等价于原来的 `return`。

ctx 里有两个必须传的东西：

- `resume(extra)`——询问中断后恢复结算用的 `opts`，要带上 `staticApplied`（`[...staticDone]`），
  否则中断恢复会把静态修正再叠一遍；
- `loseHp`——绝情要把伤害整段换成失去体力，这是核心原语，不能由包去 import `damage.ts`。

搬完的核心只剩「在哪个位置跑哪一组钩子」，四处 `hasSkill(...)` 与两个技能 id 都离开了 `damage.ts`
（`hasSkill` 从 43 处降到 39 处）。

验证：`tsc -b` 无输出；`_checks-core` 新增 7 条断言全绿；`import-guard` 新增的 `hasSkill` 计数棘轮
（39 / 1 / 4）与 P2 的包依赖棘轮都绿；`check:selfplay:fast` `failures=0` `rejected=0`；
`check:regression` 六场景 `mistakes` 全 0。

## 6.28 P1c 第十九段：伤害值修正（链祸 / 骄恣 / 畜鸣）

第十八段的钩子返回 `true` 就结束结算；这一段的三处恰恰相反：**不结束**，只把 `amount` 加一然后继续。
如果硬塞进同一个注册表，就得让钩子同时表达「已处理」和「加了几点」，语义会打架。所以另开一张表
`damage-modify-hooks.ts`：

```ts
amount = runDamageModifyHooks('amount', { state, attacker, target, damageCardId, nature, opts, staticDone }, amount)
```

钩子读当前 `ctx.amount`、返回增量（0 / +1 / +2），`run…` 负责串行累加并把结果交回核心。
四段按 `order` 10 / 20 / 30 / 40 串起来，正好复刻原来的「链祸 → 骄恣来源 → 骄恣受方 → 畜鸣」。

两处容易搞错的细节：

- 畜鸣的增量不是恒定 1：来源与受方都持有【畜鸣】时各加 1，所以钩子用 `delta += 1` 累加而不是 `return 1`；
  实体牌那条分支不加伤害、只往对方身上压一笔 `chumingDebts`，返回值仍是 0。
- 骄恣的两段是**同一技能的两个触发面**（造成 / 受到），`staticDone` 用两把不同的钥匙
  （`jiaozi_atk` / `jiaozi_def`），搬的时候不能合并成一条。

## 6.29 P1c 第二十段：天香 / 别君② / 帷幕②

这三块在 `dealDamage` 里紧挨着：弘仪 → **天香** → **别君②** → **帷幕②** → 护甲抵扣。
它们的形状与第十八段一致（push 询问后 `return`），所以直接扩了 `damage-prevent-hooks.ts` 的三个 stage，
不另开注册表。搬走的关键是**别按技能名找归属，按「谁已经持有这段逻辑」找**：

| 技能 | 落点 | 理由 |
|---|---|---|
| 天香（小乔 / 界小乔） | 新建 `xiaoqiao-skills.ts` | 该武将没有包，天香的响应结算在 `index.ts` |
| 别君②（李婉） | `brawl10-skills.ts` | 别君①与②的响应结算都在这个包里，②的触发点搬过来才算完整 |
| 帷幕②（界贾诩） | `jiaxu-skills.ts` | 完杀的濒死解析器已在这个包里 |

三个夹具上的坑，写进断言时都踩到了：

- 普通小乔的【红颜】同样把♠当♥，「手里没有♥牌」的负例要用**♣**，用♠会照常触发天香；
- 别君②的去重键是 `biejunPreventTurn === state.turnSerial`，`buildMatch()` 夹具没有 `turnSerial`，
  两边都是 `undefined` 就会被判成「本回合已防过」，必须先显式设 `turnSerial`；
- 帷幕②要摸伤害值两倍的牌，`build()` 不铺牌堆时摸 0 张——伤害仍然被防止，所以断言要同时看体力与手牌数。

## 6.30 P1c 第二十一段：刚直 / 异合 / 进谏——第三种形状

前两段搬的都是「防止伤害就 `return`」的形状。这三块不一样：

| 技能 | 形状 | 落点 |
|---|---|---|
| 刚直（审配） | 整段换成失去体力，`return` | `shenpei-skills.ts` 的 `convert` |
| 异合（SP荀彧） | 伤害 +1 **或** 双方各摸两张，继续结算 | `xunyu-sp-skills.ts` 的 `yihe` |
| 进谏（骆统） | 可能弹询问中断，也可能就地 ±1 并留反向修正 | 新建 `luotong-skills.ts` 的 `jinjian` |

一条「返回 true 就结束」的注册表表达不了「既可能结束、又可能改值」，所以另开 `damage-pre-hooks.ts`：
ctx 的 `amount` 改成可变盒子 `{ value }`，钩子直接改、调用方读回；返回 `true` 仍然表示「到此结束」。

搬这一批有个前提动作：刚直原本在 `const staticDone` **之前**。为了让三个钩子共用同一套 ctx，
把 `staticDone` 与 `resumeOpts` 的定义提前到刚直之前，`preAdjustAmount` 保持原位（刚直若命中会直接
`return`，不会影响这个快照）。

顺手把一个约束记在这里：`damage.ts` 是受检的核心文件，**不能**为了搬这三块去 `import` 具体技能包——
试过一版 helper 直连，`_import-guard-check` 立刻红。钩子注册表是唯一合规通路。

## 6.31 P1c 第二十二段：四个「整函数只服务一个技能」的 helper

这一段搬的不是内联块，而是 `damage.ts` 里四个**函数名本身就是技能名**的模块级 helper：
`maybeKangrui` / `maybeWangguanShilu` / `maybeWangaiQinliDamage` / `maybeJilueFangzhu`。
判断标准很简单：函数体第一行就 `hasSkill(…, 'xxx')`，且只有一处调用。

| helper | 技能 | 落点 | 位置 |
|---|---|---|---|
| `maybeKangrui` | 亢锐（SP张翼） | 新建 `zhangyi-sp-skills.ts` | `afterDamageAliveEarly` 10 |
| `maybeWangguanShilu` | 失路（王瓘） | 新建 `wangguan-skills.ts` | 同一锚点 20 |
| `maybeWangaiQinliDamage` | 勤励（王皑） | 并入 `new-brawl-skills.ts` | 同一锚点 30 |
| `maybeJilueFangzhu` | 极略·放逐（神司马懿） | 并入 `simayi-shen-skills.ts` | `afterDamageAliveCard` 50 |

落点判定沿用 §6.29 的口径：**谁已经持有这个武将的逻辑，就并到谁那里**。勤励拆成两段，
「摸牌」在这一处、「回合结束弃置并造成伤害」在 `new-brawl-skills.ts` 已有，所以合回一处；
放逐与忍戒 / 连破 / 完杀同属神司马懿，同理。

锚点选择上只有一个新东西：亢锐必须在 `damageTakenThisTurn` 累加**之前**，而 `afterDamageAliveJinjin`
已经排在累加之后，所以新开 `afterDamageAliveEarly`，用一次锚点调用替掉三次函数调用。
放逐没有这个约束，同锚点续 order 50 即可。

夹具坑：`simayi_shen_fangzhu` 不在武将原生技能表里（由【极略】授予），
`buildMatch()` 出来的神司马懿 `hasSkill` 恒 false，必须写 `acquiredSkills = ['simayi_shen_fangzhu']`。

## 6.32 P1c 第二十三段：修好 / 公清 / 无双②——中段的三块单点

与 §6.30 不同，这三块不是「结算最前段」，而是夹在别的修正中间的三个单点：

| 技能 | 形状 | 原位置 | 落点 |
|---|---|---|---|
| 修好（邓芝） | 询问后 `return`（防止伤害） | 同协之后、潜袭之前 | `dengzhi-skills.ts`，stage `xiuhao` |
| 公清（潘濬） | 绝对改值（改成 1）或 +1 | 誓仇之后、逆固之前 | `panjun-skills.ts`，stage `gongqing` |
| 无双②（谋吕布） | +1，回合限一次 | 凌人之后、绝烈之前 | `brawl2-skills.ts`，stage `wushuang` |

一律「一个 stage 只服务一个位置」：公清的两侧是逆固 / 战神 / 摧破 / 众信，无双②的两侧是凌人 / 绝烈，
把它们塞进同一个 stage 就等于假设这些修正的先后无所谓——事实并非如此。

公清的钩子返回的是**增量**而不是终值：`range < 3` 时返回 `1 - amount`。这样既保持「把值改成 1」的语义，
又沿用注册表的约定（增量叠加）；`amount` 本来就是 1 时返回 0、不重复记日志，与原实现一致。

这一段踩了一个 TDZ 坑：修好比原先所有 `preventCtx()` 调用点都早，而 `preventCtx()` 闭包里读的
`const nature` 原来定义在中段。断言直接报 `Cannot access 'nature' before initialization`。
修法是把 `nature` 的定义提到 `preventCtx` 定义之前（值不变，只是提前求值），不要改成在每个调用点现算。

## 6.33 P1c 第二十四段：恪守 / 竭缘——两个询问型，连 helper 一起搬

这两块是扣血中段的最后两个「弹询问就中断」的内联块，位置在绝烈之后、武烈之前。

| 技能 | 关键状态 | 落点 |
|---|---|---|
| 恪守（陆抗） | `opts.keshouDone` 记录已结算的侧别；`sameColorPairAvailable` 判同色对 | `lukang-skills.ts`，stage `keshou` |
| 竭缘（灵雎） | `opts.skipJieyuan` 防重入；`jieyuanOptions` / `isJieyuanCard` 生成选项 | `lingju-skills.ts`，stage `jieyuan` |

竭缘这一段连着两个只服务它的 helper 一起搬走了（`jieyuanOptions` / `isJieyuanCard` 在核心外没人引用）。
搬 helper 的标准是「除了这个技能没有任何调用点」，而不是「名字里带技能」——前者可以搬，
后者若还有共用（如 `removeCardFromHandOrEquip`）就要改成钩子注入。

两个 stage 之间的武烈 / 宽释 / 绝情仍是核心内联，所以没有把这两块并进同一 stage：
两侧一合并，就等于承认「恪守与竭缘之间那几块防止逻辑谁先谁后无所谓」。

## 6.34 P1c 第二十五段：狞恶 / 覆斗——尾部记账段的两块

位置在扣血尾部：狞恶在濒死之前、覆斗在本回合受伤累加之后，中间夹着其它尾部记账，所以仍是
**一 stage 一位置**，不合并。

| 技能 | 关键状态 | 落点 |
|---|---|---|
| 狞恶（界典韦） | `target.damageTimesThisTurn` 自增与二次受伤判定 | `dianwei-jie-skills.ts`，stage `ninge` |
| 覆斗（谋曹爽） | `fudouDamagedBy` 座位数组，同名来源去重 | `caoshuang-mou-skills.ts`，stage `fudou` |

狞恶把「本回合第几次受伤」的计数一起搬进了包里，因为核心除了这个技能没人读它（`turn-start-phase.ts`
的回合清零属于回合框架，留在核心）。判据仍是 §6.33 那条：只服务一个技能的 helper / 计数可以搬，
共用工具（`removeCardFromHandOrEquip`、`drawForGeneral`）不行。

夹具坑：`caoshuang_mou_fudou` 由【返势】授予、不在谋曹爽的原生技能表，`hasSkill` 恒 false，
断言里必须写 `acquiredSkills = ['caoshuang_mou_fudou']`，否则永远不会触发。

## 6.35 P1c 第二十六段：明哲 / 泥首 / 评荐——整函数不能开 stage，改用注入式出口

这一批和前几批的形态不同：`checkMingzhe`、`triggerNishou`、`maybePingjian` 不是 `dealDamage` 里的
内联块，而是**被十余处调用点静态 import 的模块级函数**（弃牌路径、行动/结束/受伤三个时机、
以及 `dying.ts` 的 deps）。给它们开钩子 stage 只会把调用点签名全部改掉，收益是零。

所以采用「核心留同名出口 + 包内自行注册」：

| 技能 | 核心出口 | 实现落点 |
|---|---|---|
| 明哲（诸葛瑾 / 界诸葛瑾） | `checkMingzhe` + `initMingzheCheck` | `zhugejin-skills.ts` |
| 泥首（屈晃） | `triggerNishou` + `initNishouHook` | `quhuang-skills.ts` |
| 评荐（许劭） | `maybePingjian` + `initPingjianHook` | `xushao-skills.ts` |

出口函数只剩一行 `hook?.(...)`，签名一律不变，因此 `options.ts`、`respond*.ts`、`skill-asks*.ts`、
`turn-end-phase.ts`、`turn-manager.ts`、`dying.ts` 的调用点零改动；注册发生在包模块求值时，
不依赖 `index.ts` 额外调一次初始化（`index.ts` 只按惯例加副作用 import）。

与 `initDiaochanSpSizhi` 的差别在于动机：那边是**初始化顺序**（`diaochan-sp-sizhi.ts` 要 import `pindian`，
不能被 damage 静态依赖）；这里是**归属**（整函数只服务一个武将）。两种都落在「核心不 import 包」这条线上。

顺带删掉 `dealDamage` 里在调 `maybePingjian` 之前的 `hasSkill(target,'xushao_pingjian')`：
判在实现内已经有一份，外面再判一次是把同一条件写两遍，改造后必然变成重复。

代价与自检：出口在未注册时是空操作，等价于「没有这个技能」，不会静默改判；但这样一来，
**只 import `damage.ts` 而不 import 桶文件的检查**看不到这三个技能——目前 `_checks-core.ts`
就是从桶文件取的 `maybePingjian`，新断言也照此写，避免再次踩到。

## 6.36 P1c 第二十七段：仁政 / 死志——共用 helper 里的记账与重复判定

这两处不是新形态，但各有一个坑值得记下来：

| 点 | 形状 | 落点 |
|---|---|---|
| 仁政（骆统） | 被两处调用的 helpers `notifyRenzhengOnce`（护甲吸收 / 减伤记账） | 实现进 `luotong-skills.ts`，核心留 `initRenzhengHook` + 同名出口 |
| 死志（SP貂蝉） | 外层 `hasSkill` + 内层实现已判同一条件 | 删外层判，判定交给既有 `sizhiAskHook` 的实现 |

仁政的去重键 `renzheng` 写在 `staticDone` 集合里，`done.add` 的位置在「找持有者之前」——
这个先后不能调：先标记再找持有者，才能保证即使持有者已阵亡、本次伤害也只结算一次仁政。
搬实现时把这个顺序原样带走了，没有顺手改成「找到了才标记」。

死志是典型的两层重复判定：核心判一次、`maybeDiaochanSpSizhi` 第一行又判一次。删外层判是安全的，
因为新断言的第二条专门覆盖「非持有者受伤不询问」——只留实现内那一份，误触发会被直接抓到。
顺带记：`initDiaochanSpSizhi` 的注入动机和本批其它 setter 不同，它是因为 `diaochan-sp-sizhi.ts`
要 import `pindian`（会反向依赖 damage），属于初始化顺序问题，不是归属问题。

## 6.37 P1c 第二十八段：奇才② / 寸目 / 展骥——共用 helper 只能钩子化，`damage.ts` 清零

前几批搬的都是「一技能一函数」，这一批是反例：三处嵌在两个共用 helper 里，
`removeCardFromHandOrEquip`（所有取手牌/装备的路径）与 `drawForGeneral`（所有经由核心的摸牌）。
搬走整函数会同时改掉几十个调用点，所以改成钩子。

| 技能 | 挂钩位置 | 落点 |
|---|---|---|
| 奇才②（界黄月英） | 装备离区前，`equip-loss-hooks.ts` 的否决表 | 新建 `huangyueying-skills.ts` |
| 寸目（许攸 / 彭羕） | 摸牌前决定方向，`draw-event-hooks.ts` 的 source 表 | 新建 `xuyou-skills.ts`（两 id 共用） |
| 展骥（SP庞统） | 获得牌记账之后追加，`draw-event-hooks.ts` 的 extra 表 | 并入 `pangtong-sp-skills.ts` |

两条设计选择值得记：

1. **否决钩子返回原因字符串，不返回布尔**。奇才的取消要带一句给玩家看的原因，而且这句文案属于技能。
   返回 `string | null` 让核心只做「有原因就 `{ error }`」，核心里不残留技能文案。
2. **摸牌「张数」与「方向」分成两张表**。它们本来是同一段 `if` 的两个分支，但语义独立：
   合到一张表就得约定「返回什么表示方向」，后来的钩子只能二选一。

`牌堆底摸出的牌仍需 noteDeckDraws` 这一步留在核心——它属于牌堆框架，不是技能。
同理，展骥的追加摸牌用 `drawCards` 而不是再进 `drawForGeneral`，否则会绕回 extra 表自己。

本段结束后 `damage.ts` 的 `hasSkill` 出现次数为 **0**，基线保留为 0（不是删除条目），
这样之后任何人往 `damage.ts` 里加武将单点判定都会被 `_import-guard-check` 拦住。
全仓剩下的单点判定：`dying.ts` 1 处、`legal-actions.ts` 4 处。

## 6.38 P1c 第二十九段：空城 / 流转 / 奇才①——合法目标守卫，`legal-actions` 只剩无谋

合法性判断和结算不同：它被候选层与 AI 反复调用，不能弹询问、不能写状态，所以这批用的是
「纯查询守卫」而不是伤害那套 stage。

| 技能 | 挂钩 | 落点 |
|---|---|---|
| 空城（诸葛亮） | `target` stage（返回 false = 不可指定） | 新建 `zhugeliang-skills.ts` |
| 流转（刘巴） | `trickTarget` stage | 新建 `liuba-skills.ts` |
| 奇才①（黄月英 / 界黄月英） | `rangeFree` 表（返回 true = 无视距离） | 并入 `huangyueying-skills.ts` |

**为什么 `target` 与 `trickTarget` 必须分开**：`targetAllowed` 不只服务锦囊候选，还服务借刀杀人的
双目标校验（`wmSlash` 分支直接对两名目标调 `targetAllowed`）。流转若并进 `target`，
借刀的持刀者/被杀者会被一起过滤，表现为「这张借刀永远不可用」——这是搬这一批最容易踩的坑。

`rangeFree` 的签名故意不带 `Card`：它的落点是顺手牵羊 / 兵粮寸断的距离检查，本来就不看具体牌。
带上牌参数会诱导后来者在「任意牌」上复用这条豁免。奇才① 的判据仍是基 id 查询
（同时命中界版），与搬走前一致。

遗留：空城的**结算侧**判据（`card-play.ts` / `respond-*.ts` / `skill-resolve.ts` 等十余处）
与流转的**结算侧**剔除（`card-use.ts` / `brawl16-skills.ts`）仍是各自内联，和守卫表是两份实现。
收敛属于下一批「单点谓词化」：不改逻辑，只把各处改成调用同一个谓词函数，
否则守卫表与结算层迟早会漂移。

## 6.39 P1c 第三十段：空城判据单点收敛——31 处内联变一个谓词

§6.38 留的尾巴：「守卫表」和「结算层」是两份实现，迟早漂移。这批把它收成一份。

做法是在 `src/engine/target-predicates.ts` 里放一个纯谓词：

```ts
kongchengBlocksTarget(g) = g.hand.length === 0 && hasSkill(g, 'zhugeliang_kongcheng')
```

放 `engine/` 根而不是技能包里，因为引用它的 18 个文件多数不在 `PACK_VALUE_IMPORT_ALLOWED` 名单里；
谓词模块不是技能包，不受「核心不得 import 技能包」约束，但仍受「核心不得认武将 id」这条的自查约束——
所以又把这条自查写成检查项：

> `空城的引擎判据只有 target-predicates.ts 一处`：扫描 `src/engine`（跳过 `ai/`），
> 任何文件里出现 `hasSkill(..., 'zhugeliang_kongcheng')` 就报错并列出文件名。

这条在收敛前会列出 18 个文件，收敛后为空。它比「记住不要内联」可靠：以后有人想加一处，
检查会直接说出文件名。

三个写法变体（先判技能 / 先判手牌 / 外层取反）都收敛到同一谓词——两者都是纯读，交换顺序等价，
取反仍留在原处，所以是等价变换而不是重写。

AI 侧不动：`local-ai*` / `ai-*` 里用的是 `knowsSkill`（玩家是否**知道**这个技能），
和引擎的「是否真持有」是两个问题。新检查显式跳过 `ai/`，避免把这类「信息可见性」判断误当成技能判定。

操作上的坑记一笔：给 18 个文件批量插 import 时，用「最后一行以 `import ` 开头」当锚点会命中多行
import 的 `import {` 首行，语句被插进花括号里，5 个文件当场语法报错。锚点要取
「以 `} from '...'` 结尾的行，或单行 import」。

## 6.40 P1c 第三十一段：流转判据收敛——标记 / 拦截 / 回收共用一份查找

流转有三段，落点各不相同，但「谁是刘巴」这件事被重复了三遍：

| 段 | 位置 | 原写法 |
|---|---|---|
| 标记 | `brawl16-skills.ts` | `findIndex(g => g.alive && hasSkill(g,'liuba_liuzhuan'))` |
| 拦截 | `card-use.ts` / `legal-actions.ts` | 同上（两处各一份） |
| 回收 | `brawl16-skills.ts` | `find(...)`，再取值 |

收敛成 `src/engine/liuzhuan-predicates.ts` 的两个函数：`liubaOwnerIndex` 与
`liuzhuanAllowsTarget`。后者把「带本回合标记 + 目标就是刘巴 + 刘巴不是自己的目标」三条判据一次说清，
候选层（守卫表）与结算层（`card-use.ts`）都调它。

放 `engine/` 根的理由与空城同：`card-use.ts` 不在按值导入技能包的白名单里。

## 6.41 P1c 第三十二段：旧版无谋判据收敛——`legal-actions` 的单点判定归零

燔心授予的旧版【无谋】被拆在两层：`legal-actions.ts` 判「没有暴怒则此牌无效」，
`card-use.ts` 结算时再判一次并扣标记。两份判据一旦漂移，就会一边说能出一边说无效。

新文件 `src/engine/fanxin-predicates.ts` 三个函数分层：

- `wumouApplies` —— 牌型 + 技能，纯判据；
- `wumouBlocked` —— 适用但标记不足，给可用性侧；
- `wumouPay` —— 结算侧：扣标记 + 记日志，返回 null（放行）或错误原因。

把「扣标记 + 日志」也搬进来，是为了让「无谋」这件事只有一处知道怎么付费；
否则可用性侧和结算侧会各自维护一份「扣多少、记什么日志」。

**不要与新版神吕布的 `lvbu_shen_wumou` 混淆**：那是「普通锦囊当【杀】使用」，实现在 `brawl29-skills.ts`，
本批没碰；新检查也只匹配旧版 id。两个技能 id 只差前缀，落点完全不同，这是容易改错的地方。

至此 `damage.ts` / `dying.ts` 之外的第三处核心文件 `legal-actions.ts` 单点判定为 **0**；
全仓只剩 `dying.ts` 一处（劝封①，第三十三段处理，见 §6.42）。

## 6.42 P1c 第三十三段：`dying.ts` 最后一处归位——`hasSkill` 是别名，不是行为

先前的批次记录把 `dying.ts` 剩下的那处写成「断肠」，读下来是记错：真正的位置是
`resolveYanghuiyuQuanfengDeath`（劝封①）里获得阵亡者技能的那句：

```ts
.filter(id => !lostOnCard.includes(id) && !hasSkill(yh, id))
```

**归属判定**：这不是「核心认识某个武将」。`id` 来自 `getGeneralById(target.generalId).skills`，
是动态值；问的是「这个技能此刻是否还在这名角色身上」。所以空城那种纯谓词化不适用
（谓词化的收益是「同一判据多处共用」，这里只有一处），伤害那种开 stage 也不适用
（它不在结算流程里，是一个集合构造）。

真正的问题是**命名层面**：`game-actions/base.ts` 把 `generalHasSkill` 以 `hasSkill` 的名字再导出一次，
ratchet 只认 `hasSkill(` 这个字面量，于是「动态 id 的拥有性查询」与「字面量 id 的单点判定」
被算成同一类债。本批的做法是把两者在写法上分开：

- `dying.ts` 直接从 `../skill-state` 引 `generalHasSkill`（与 `hasSkill` 是同一函数，
  `skillMatches` 负责 `_jie` / `_jing` 形态归一），并从 `./base` 的导入里去掉 `hasSkill`；
- `HAS_SKILL_BASELINE` 的 `dying.ts` 记 **0**。

**别让检查变成空壳**：因为是同函数换名，行为断言（`_checks-core.ts` 新增 2 条：劝封不重复获得已有技能、
体力上限 +1 且回复、结算前失去【弘仪】）在把名字换回去时**仍然通过**。
真正的守卫是基线本身——退回 `hasSkill(` 会让计数变 1 > 0 直接报红。这类「只改可观测写法」的批次，
断言只能落在 ratchet 上，这一点要写明白，否则下次会误以为新加的断言能防住回退。

**顺带记一次归因**：本批回归 `ddz-landlord` 由 186 步变 156 步，其余五场逐项不变。
先把 `dying.ts` 临时改回旧写法单跑 `runDdzSelfPlay('landlord', 8000)`，复现的仍是 156，
说明与本批无关；再对时间线——上一批回归结束到本批启动之间，`respond-*` 与 `turn-*` 被并行改了十来处。
以后遇到「只一场步数变」的漂移，用「临时回退 + 单跑该场」比逐文件比对快得多。

## 7. 相关文档

- 分层与入口：`docs/design/arch-overview.md`
- 依赖守卫现状：`client/checks/engine/_import-guard-check.ts`、`client/checks/repo/_skill-packages-check.ts`
- 批次纪律与断言要求：`AGENTS.md`「修复纪律」「提交与工作区」
