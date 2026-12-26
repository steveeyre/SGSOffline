# AI 决策全链路与缺陷分析

> 口径（2026-12-05 核对）：本文的 `文件名:行号` 是 HEAD `1f268aa` 时期的快照，当前工作区已整体漂移（`aiPlayOne` 895→990、`aiAct` 3939→5042，其余差值 90–840 行不等）。**定位请按函数名 / 小节标题**，行号只作方向参考。文中引用的 `docs/武将定位校验/` 目录已不存在，等价材料见 `docs/design/position-scoring.md` 与 `docs/武将标签/generals-tags.xlsx`。

> 汇总对象：`docs/design/AI决策链路/01-选将与战略目标.md`、`02-集火目标与出牌顺序.md`、`03-技能发动与手牌管理.md`。
> 本文不是三份文档的摘抄：每一条结论都回到代码复核过，与前序文档冲突处以代码为准并在 §11 单列。
> 只读产出：未改任何源码、数据与配置，未 git 提交，未跑长时自对弈（只跑了三支引擎检查与只读统计探针）。
>
> **行号口径**：`HEAD 1f268aa` + 当前工作区未提交改动。函数级引用写成 `文件:起始行-结束行`（结束行取自编辑器大纲），
> 行号可能随改动漂移 ±5；与前序文档的行号有出入时，以本文为准（本文逐条复核过）。
> **代码根**：`client/src/engine/`（下文省略该前缀的路径均相对此处）；检查在 `client/checks/engine/`。

---

## 0. 一页速读

**这条链路是什么**：单机对局里 AI（「梅理」）从开局到出手的全部规则决策，分成六段：
选将 → 战略目标 → 集火目标 → 出牌顺序 → 技能发动 → 手牌管理。
六段不是串行的流水线：前三段按回合/每步重算，后三段在同一次 `aiPlayOne` 里交织（§1.2 有时序图）。

**最该先看的三件事**（都是本文复核后仍成立的高危项）：

1. `manchong_yuce`（御策）没有 AI 分支，落到通用语义回退后**每次受伤都会主动让敌方满宠回复 1 点体力**
   （`ai-skill.ts:47-58` 的 `heal → +10`，`ai-skill-option.ts:964-972`）。可确定性复现，见 §9.2-H1。
2. 触发技确认默认 `decline`（`ai-respond-branches.ts:164`），AI 侧只有约 104 个确认分支；**102 个引擎询问在 AI 决策层找不到字面量**
   （计数来自 03 §5.1 的扫描，本文只逐条复核了分支结构），
   其中 81 个在 03 §5.2 逐条列出（合并成 64 条）。这些武将在自对弈里等于白板，且没有任何检查会发现（§9.2-H2）。
3. 目标层（`detectObjective`）选出的目标**只以 +8 分进入动作分**，而【杀】/拆/顺/酒仍旧钦定战略层 `strategy.focusIndex`
   （`local-ai.ts:2520`、`:2234`、`:2478`）。「这回合要打谁」在两个地方各说一遍（§9.2-H4）。

**规模与覆盖（撰写时实测，命令见 §12；换池或补登记后按探针重算，不要当成固定基准）**：

| 指标 | 值 | 来源 |
| --- | --- | --- |
| 池内武将 / 全量武将 | 以所选池的实际大小为准 | 探针 A |
| 池内技能总数 / `SKILL_SCORE` 命中 | 命中率约四成（具体数量随池变化） | 探针 A |
| 全部技能未登记（评分退化为 6 分/技能）的武将 | 清单见探针输出 | 探针 A |
| 池内缺 `GENERAL_ROLES`（`rolesOf` 缺省返回 `['core']`）/ 缺 `POSITION_ROLE_BY_ID` | 缺口数见 `auditGeneralTables()` | 探针 A |
| `base` 极差（全池）/ 单个 16 人池 | 两个作用域分别统计 | 探针 A |
| `position × 0.5` 极差（全池）/ 单个 16 人池 | 两个作用域分别统计 | 探针 A |
| `ai-config.ts` 登记的可调参数 | 15 条固定项 + 每条 `tendency.*` + 8 条 `value.weight.*` | `ai-config.ts:37-98` |
| 结论：选将/目标/技能/留牌四段的数值**一条都没登记** | — | §8.1 |

**既有检查现状（本次实跑）**：

| 检查 | 结果 |
| --- | --- |
| `checks/engine/_checks-ai.ts` | 全绿（含 `[选将]` 抓将断言、`[目标层]`、`[选将表一致性]`） |
| `checks/engine/_variant-check.ts` | **2 项 FAIL**：`lushu_jing_tamo / _dingzhou / _zhimeng` 未登记为变体独有；`ALL_SKILL_IDS` 里 `lushu_tamo / lushu_dingzhou / lushu_zhimeng` 是幽灵 id |
| `checks/engine/_checks-skills-1.ts` | **1 项 FAIL**：`有闪且非留闪却硬吃致死伤害 → dodge-decline-lethal`（断言仍传 `currentDamage: 1`，而 `_mistakes.ts:105` 已收紧到 `>= 2`） |

三处失败**都不是本链路缺陷的直接体现**；但其中一处与本链路的失误统计同源（`_checks-skills-1` 的 `dodge-decline-lethal`），
另一处会干扰本链路分支的批量补齐（`_variant-check` 的技能 id 台账）。§10 逐条给出关系。

---

## 1. 全链路总图与时序

### 1.1 结构图

```mermaid
flowchart TD
    subgraph DRAFT["① 选将（ai-draft.ts）"]
        D1["createLocalMatch<br/>洗池取16 · local-match.ts:55"] --> D2{"waitingForPickYield?"}
        D2 -->|"暖方"| D3["decidePickYield<br/>ai-draft.ts:171-188"]
        D2 -->|"冷方"| D4["返回 false（等暖方）"]
        D3 --> D5["localPickGeneral / handlePickYield"]
        D5 --> D6["逐候选 draftScore<br/>ai-draft.ts:67-90"]
        D6 --> D7["+0.4×抢人前瞻<br/>ai-draft.ts:226-235"]
        D7 --> D8["argmax → localPickGeneral"]
        D8 --> D9["布阵 rankDeployments<br/>ai-draft.ts:250-283<br/>（只按 positionScore）"]
    end

    D9 --> R["对局回合开始<br/>aiAct · local-ai.ts:3939"]
    R --> S1

    subgraph STRAT["② 战略目标（ai-strategy.ts）"]
        S1["analyzeStrategy<br/>ai-strategy.ts:43-172"] --> S2["focusIndex / pressure /<br/>enemySaving / enemyCarryIndex(死)"]
    end

    S2 --> S3

    subgraph OBJ["③ 集火目标（ai-objective.ts + ai-policy.ts）"]
        S3["enemyPlans → 威胁度<br/>ai-memory.ts:546"] --> S4["rankEnemies +10<br/>ai-respond-helpers.ts:176-185"]
        S4 --> S5["detectObjective 五档优先级<br/>ai-objective.ts:67-138"]
        S5 --> S6["preferredTarget<br/>local-ai.ts:1080-1081"]
        S6 --> S7["reachableFocus → focusTarget<br/>ai-policy.ts:237-240"]
    end

    S7 --> P1

    subgraph PLAY["④ 出牌顺序（local-ai.ts aiPlayOne:895-3526）"]
        P1["候选报价 offer()<br/>990-1013"] --> P2["目标层序列 +0..30<br/>斩杀窗口 +120 / 装备 −120"]
        P2 --> P3["estimateAction<br/>preset+gain−risk+strategic<br/>ai-policy.ts:405-407"]
        P3 --> P4["门槛 PASS_SCORE 动态化<br/>local-ai.ts:3156-3185"]
        P4 --> P5["choosePlan → turnValueOf+PLAN_BONUS<br/>ai-policy.ts:369-386 / 439-457"]
        P5 --> P6["宏动作 PIMC（默认开）<br/>MACRO_MARGIN=8 才改判"]
        P6 --> P7["ranked 逐个 run()，成功即返回<br/>重入 aiAct → 重新打分"]
    end

    subgraph SKILL["⑤ 技能发动（两侧）"]
        K1["主动侧：aiPlayOne 内联报价<br/>local-ai.ts:1188-3133"]
        K2["触发侧：respondSkillActivateConfirm<br/>ai-respond-branches.ts:154-1277<br/>默认 decline"]
        K3["选项层 pickSkillOption<br/>→ default 语义表 ai-skill.ts:47-58"]
        K4["选目标 / 选牌<br/>respondChooseTarget:1280<br/>respondSkillPickCard:2367"]
    end

    P1 -.->|"同一个候选池"| K1
    P7 -->|"引擎发问"| K2
    K2 --> K3
    K2 --> K4

    subgraph HAND["⑥ 手牌管理"]
        H1["keepValue：staticKeepValue + 情境 + 技能白名单 + 重复衰减<br/>ai-keep-context.ts:63-71 / 152-205"]
        H2["代价支付：lowestValueCards / junkCardIds&lt;60<br/>local-ai.ts:349-394"]
        H3["弃牌阶段 aiDiscard<br/>local-ai.ts:3860-3900"]
        H4["响应存货：pickDodge/pickSlash/negateOptions<br/>ai-respond-helpers.ts:218-281 / 501-518"]
    end

    K1 -.->|"代价从手牌里扣"| H2
    P4 -.->|"同一次决策"| H1
    P7 --> H3
    K2 --> H4
```

### 1.2 时序说明（为什么章节顺序与任务书不同）

任务书的六段顺序是「选将 → 战略 → 集火 → 技能发动 → 手牌管理 → 出牌顺序」。真实执行时序不是这样，本文按**真实时序**编排，
并在每节开头标注它在时间轴上的位置：

| 本文节 | 环节 | 真实执行时刻 | 与前序文档的对应 |
| --- | --- | --- | --- |
| §2 | ① 选将（含让先、抓将、布阵） | 开局一次 | 01 §2 |
| §3 | ② 战略目标制定 | 每次 `aiAct`（每个行动单元、每个动作之后重入） | 01 §3 |
| §4 | ③ 集火目标选择 | 战略层之后，同一次 `aiPlayOne` 内 | 01 §3.3 / 02 §2 |
| §5 | ④ 出牌顺序（报价→门槛→计划→排序→搜索→执行） | 集火目标定完之后，直到 PASS 或执行成功 | 02 §3 |
| §6 | ⑤ 技能发动（主动侧在④的报价里，触发侧在响应期） | 主动侧与④同刻；触发侧在引擎发问时（回合内外都可能） | 03 §2 |
| §7 | ⑥ 手牌管理 | 贯穿：④⑤ 的代价支付用 `keepValue`；弃牌在阶段末；响应存货在响应期 | 03 §3 |

一句话：**④「出牌顺序」是先于 ⑤⑥ 的骨架，⑤⑥ 是它内部的两类输入**。任务书把「技能发动、手牌管理」放在出牌顺序之前，
是把「决策维度」当成了「执行阶段」；本文按执行阶段重排，六段内容一个不少。

**「每步重入」是理解整条链的钥匙**：`aiPlayOne` 执行成功一个动作就 `return`，`aiAct` 再次进入，
战略层、目标层、全部候选分都会用**最新局面**重算（`local-ai.ts:3492-3526`）。所以链路里的任何「状态」都只对一个动作有效，
不存在跨动作的稳定计划——这也是「集火目标频繁切换」观感的根源之一（§9.3-M16）。

---

## 2. ① 选将：让先 → 抓将 → 布阵

**入口**：`aiAct`（`local-ai.ts:3939`）第一件事就是 `aiDraft`（`:3945`）→ `ai-draft.ts:288` → `aiDraftRaw`（`:190`）。
三个分支按 `state.phase` 分派：`GENERAL_PICK` + `waitingForPickYield`（`:195`）、`GENERAL_PICK` 轮到我（`:204-247`）、`DEPLOY`（`:250-283`）。

### 2.1 池、序列、座次

| 事实 | 位置 | 值 |
| --- | --- | --- |
| 池大小 | `local-match.ts:55` | 偏好池洗牌后 `slice(0, 16)` |
| 池版本 | `local-match.ts:48`；`generals.ts:5114` 附近 | `classic2013` / `balance` / `balance_ext` / `brawl`，未知值抛错 |
| 选将序列 | `shared/src/types/state.ts:20-30` | `WARM, COOL, COOL, WARM, WARM, …`（16 抓，各 8 人） |
| 让先后序列 | `local-match.ts:78-81` | 整表冷暖对调 |
| 座次 | `local-match.ts:154-162` | 冷 A → 冷主 → 冷 B → 暖 B → 暖主 → 暖 A |
| 起手牌 | `local-match.ts:196-199` | 暖主 5 张，其余 4 张 |

**16 人池抓 16 次，无人落选**。选将不是「谁会被剩下」，而是「这 8 个人怎么分配到三个座位」。

### 2.2 让先判定 `decidePickYield`（`ai-draft.ts:171-188`）

```text
coreScore(g) = scoreGeneral(g) + Σ_other 0.5×clamp(synergyWeight,0,4) + 4×|{other: synergyWeight ≥ 5}|
rank = sort(coreScore desc, id asc)                      # 并列用 id 定序（:178）
coreCount = |{g : coreScore ≥ top − CORE_GAP(12)}|
top < CORE_FLOOR(60)   → 先选
coreCount ≥ 2          → 让先
否则                    → 先选
```

- 常量：`CORE_PARTNER_WEIGHT=5` / `CORE_PARTNER_BONUS=4` / `CORE_GAP=12` / `CORE_FLOOR=60`，全在 `ai-respond-helpers.ts:124-127`。
- 只有暖方会决策（`ai-draft.ts:197`），冷方在 `waitingForPickYield` 时直接 `false`（`:202`）。
- 落子 `handlePickYield` 只翻 `yieldedPick`（`local-match.ts:89-103`），实际序列由 `pickSequenceFor` 反查。
- **无任何配置项**：60/12/5/4 既不进 `ai-config`，也不受 `validateAiConfig` 约束。

### 2.3 抓将评分 `draftScore`（`ai-draft.ts:67-90`）

```text
total = base + synergy + denial + composition + counter + 0.5 × position     # :88
        + 0.4 × (rivalNow.score − rivalAfter.score)   # 仅对手已选人时，:232-235
```

| 项 | 实现 | 量纲/上限 | 数据源 |
| --- | --- | --- | --- |
| `base` | `scoreGeneral`（`:116-130`） | `maxHp×10 + Σ(SKILL_SCORE[skill] ?? 6) + 类型分`；3 血再 −6；极差按「单个 16 人池」与「全池」两个作用域分别统计 | `SKILL_SCORE` `local-ai.ts:397-527` |
| `synergy` | `synergyBonus`（`ai-respond-helpers.ts:70-74`） | `min(Σ synergyWeight, 12)` | `SYNERGY` `general-meta.ts:200-351` |
| `denial` | `denialBonus`（`:77-81`） | `min(10, round(1.2×max synergyWeight))` | 同上 |
| `composition` | `compositionBonus`（`:87-97`） | 缺口 +14，同定位重叠 −3/个 | `GENERAL_ROLES` `general-meta.ts:8-186` |
| `counter` | `counterBonus`（`:105-110`） | `1.5 × best matchup`，matchup ∈ [−2.5, 2.5] | `positionScore(...).matchup` |
| `position` | `pickValue(...).deployGain`（`position-score.ts:436-452`） | ×0.5 后极差 4.5（16 人池）/ 7.17（全池） | `POSITION_WEIGHTS` `position-score.ts:204` |

对手下一抓预测 `predictRivalPick`（`ai-draft.ts:101-114`）只算 `scoreGeneral + synergyBonus + denialBonus`，
**不含** `composition/counter/position`——注释（`:97-100`）给的理由是 336 种布阵枚举会把决策拖慢一个量级。
于是「抢人差额」是两个不同口径分数的差。

**量纲结论**：`base` 的极差是 `position×0.5` 的 7 倍以上，位置项只能修正同分档位，不能纠强度（复现数据见 §12.2 探针 A）。

### 2.4 布阵（`ai-draft.ts:250-283`）

```text
ctx = { faction, pickStep: 16, team: picked, rival: rivalPicked }          # :259
best = argmax over C(8,3)×3! = 336 方案 of Σ positionScore(..., matchupModel:'worst').total
```

- `rankDeployments`（`position-score.ts:367-401`）：每个三人子集把 `ctx.team` 换成该子集（`:380`），配合分只在上阵三人之间算。
- 位置分构成（`position-score.ts:300`）：
  `total = POSITION_BASE[slot] + traitFit + roleBias + override + synergy(≤12) + matchup(±2.5)`
  - `POSITION_BASE` `position-score.ts:232`；`POSITION_TRAIT_SCALE = 0.85` `:231`
  - `ROLE_TRAITS` `position-roles.ts:41`；`POSITION_WEIGHTS` `position-score.ts:204`
  - `SLOT_OVERRIDE` `position-roles.ts:413`；`ROLE_SLOT_BIAS` `position-roles.ts:463`
- **不加 `base`**。这与前序文档 01-D05（本文 §9.2-H7）以及 `docs/design/position-scoring.md:206` 的
  公式（`Σ[Base + PositionScore]`）直接冲突。

**配置依据（本节全部无登记项）**：池/序列/座次 `local-match.ts:55,78-111,154-162`；分值表 `SKILL_SCORE` `local-ai.ts:397`、
`SYNERGY` `general-meta.ts:200`、`GENERAL_ROLES` `general-meta.ts:8`、位置表 `position-score.ts:204,231,232` /
`position-roles.ts:41,413,463`；让先与抓将系数 `ai-respond-helpers.ts:94-127`；位置项系数 `ai-draft.ts:88`。

---

## 3. ② 战略目标制定（`ai-strategy.ts`）

**入口**：`aiPlayOne` 第 2 步 `analyzeStrategy(state, playerId)`（`local-ai.ts:948`），返回值 `StrategyView`（`ai-strategy.ts:24-41`）。

### 3.1 决策内容

`ai-strategy.ts:43-172`，只用公开信息（座位、体力、手牌数、结构化日志 `meta`）：

1. 回看最近 `STRATEGY_EVENT_WINDOW=48` 条 `use`/`damage` 事件，扫描上限 `STRATEGY_SCAN_LIMIT=400` 行（`:16-18`、`:69-77`）；
2. 同名武将无法判定归属时整条丢弃（`:52-63`）；日志优先读 `entry.meta`，缺失才 `inferLogMeta`（`:73`）；
3. 伤害行按「我方挨打」计 `pressure[seat] += 2`（`:87-95`）；敌方出手指向我方 `+1`（`:115-118`）；
4. `ourHits` 只统计**当前大回合**（`:101-112`，`sameRound` 见 `:86`）；
5. **集火目标** `focusIndex`：`enemyRankScore` 取最大（`:121-136`），平手时保留靠前座位（`:132` 严格 `>`）；
6. 「对手核心」`enemyCarryIndex`：`hp×3 + hand×2 + (rolesOf含core?8:0) + (主帅?4:0)`（`:139-151`）——**无消费者**；
7. 被针对最狠的己方座位 `pressureIndex`（`:153-160`）；
8. 对手攒牌 `enemySaving`：平均手牌 ≥2.5 且近期出手 ≤1（`:163-166`）。

### 3.2 产出如何被消费

| 字段 | 消费点 | 效果 |
| --- | --- | --- |
| `focusIndex` | `local-ai.ts:1071`（进目标层）、`:953`（敌方排序 +10）、`:1081`（出牌回退）、`:2520`/`:2234`/`:2478`（钦定目标） | 主导「打谁」 |
| `pressureIndex` | `local-ai.ts:1084-1088` | 主帅被压 `defense+10`，自己被压 `+8` |
| `enemySaving` | `local-ai.ts:1090`（`tempo.hold += 8`）、`:2353` 等 | `tempo.hold` 无读取点 → 实际只影响决斗/关键锦囊打折 |
| `teamCommitment` | **仅检查**（`_checks-ai.ts:514-524`） | 决策层零消费 |
| `enemyCarryIndex` | **无** | 死字段 |

### 3.3 回合气质 `matchTempo`（`ai-policy.ts:102-134`）

| 条件 | 修正 |
| --- | --- |
| 先手方 | burst +30 / control +15 / output +5 / defense +20 / hold 0 |
| 后手方 | control +20 / output −10 / hold +10 |
| 我方主帅 `hp ≤ 2` | defense +30 / burst −20 / hold +30 |
| `killWindow` | burst +10 |
| `commanderKill` | burst +30 / output +10 |
| 敌/我虚弱 | burst +6 / defense +6 |

`aiPlayOne` 继续叠加：主帅被压 +10、自己被压 +8（`:1084-1088`）、攒牌 `hold+8`（`:1090`）、
我方剩余行动多 `burst+6` / 少 `defense+8`（`:1107-1109`）、对手预计伤害 `defense += min(18, round(incoming×8))`（`:1113-1114`）。

**注意**：`Tempo.hold` 与 `Tempo.aggressive` 被赋值却从未被读取（`ai-policy.ts:89`、`:111`、`:116`、`:121`；`local-ai.ts:1090`）。

### 3.4 胜负口径

`killEndsGame`（`lethal.ts:112-124`）：经典局杀主帅即胜；斗地主地主亡即农民胜；成双某方全灭才结束。
本作**没有身份局**：`GameMode` 只有 `classic / doudizhu / huanle_shuang`（`shared/src/types/cards.ts:35-39`），
敌我全程由 `faction` 判定（`local-ai.ts:166-169`、`ai-strategy.ts:46-47`）。

**配置依据**：tempo 增减全部硬编码在 `ai-policy.ts:108-131`；压力/攒牌修正 `local-ai.ts:1084-1114`；
事件窗口 `ai-strategy.ts:16-18`。本节**没有**可在 `ai-config.ts` 校验或在补丁里覆盖的参数——
唯一相关的是 `policy.*` 三件套（`ai-config.ts:39-43`），它们作用于④的门槛，而非本节的战略判断。

---

## 4. ③ 集火目标选择

**入口**：`detectObjective`（`ai-objective.ts:67-138`），在 `local-ai.ts:1070-1077` 组装上下文，产物落到三个地方：
`preferredTarget`（`:1080-1081`）、`focusTarget`（`:1104`）、`terms()` 的 +8（`:1097-1099`）。

### 4.1 三层目标口径

| 层 | 函数 | 产物 | 强度 |
| --- | --- | --- | --- |
| 战略层 | `analyzeStrategy`→`enemyRankScore` | `focusIndex` | 直接钦定【杀】/拆/顺/酒的目标 |
| 目标层 | `detectObjective` | `ObjectivePlan{kind,priority,targetIndex,sequence}` | 序列加成 0..30；座位 +8 |
| 出牌层 | `targetScore`（`ai-policy.ts:185-199`） | 每个动作的目标修正 | clamp[−10, 28] |

### 4.2 目标层优先级表（`ai-objective.ts`）

| 优先级 | kind | 触发条件 | sequence | 座位语义 |
| --- | --- | --- | --- | --- |
| 120 / 100 | `focus-core` | `focus` 存在且（`commanderKill` 或 `killWindow && focus.hp ≤ 2`）（`:72-81`） | wine→slash→lihuo→longdan→wusheng→duel→fire_attack→barbarians→arrows | 打敌人 |
| 105 / 95 | `break-ally-delayed` | 任一存活队友判定区有乐/兵粮/闪电（`:84-93`） | dismantle_ally→steal_ally | 打自己人 |
| 85 | `limit-enemy-next` | 某敌人 `actsThisRound && threat > 0` 且未被延时（`:96-109`） | overindulgence→supply_shortage→dismantle→steal→borrow_sword | 打敌人 |
| 75 | `protect-ally` | 队友 `hp ≤ 1`，或 `hp ≤ 2 && hand ≤ 2`（`:112-122`） | peach_garden→harvest→equip_armor→equip_plus_horse→steal_ally | 打自己人 |
| 55 | `focus-core`（兜底） | 有集火目标（`:125-134`） | 同斩杀序列 | 打敌人 |

`objectiveFocusIndex`（`:44-51`）：`protect-ally` / `break-ally-delayed` 返回 −1，座位不在敌方名单也返回 −1 → 调用方退回 `strategy.focusIndex`。

### 4.3 三个分数的量纲（同一概念、三套数）

| 概念 | 出现处 | 数值 |
| --- | --- | --- |
| 「1 血目标更该打」 | `targetScore` | `12×(3−hp)` ×0.15 → **1.8/点**（`ai-policy.ts:191`） |
| 同上 | `enemyRankScore` | `6×(maxHp−hp)`，另 `hp ≤ 1` 再 **+35**（`ai-policy.ts:223`、`:225`） |
| 同上 | `slashTargetValue` | 空手 +35、可斩杀 +50（边锋）/ +70（主帅）（`ai-respond-helpers.ts:147-151`） |
| 主帅权重 | `enemyRankScore` / `targetScore` | +40 / +100（×0.15 = 15） |
| 集火加权 | `focusBias` / `enemyRankScore(focus)` | 12（`local-ai.ts:1105`）/ 10（`ai-policy.ts:229`） |

`targetScore` 的饱和点：`raw` 对主帅至少 100，加上 threat(≤60)、失血(≤36)、手牌(≤40)、斩杀(≤25) 很容易越过
`28 / 0.15 ≈ 187`，于是被 `Math.min(28, ...)`（`ai-policy.ts:198`）钳平——任何两个「主帅/高威胁」目标同分，
同分后由 `|| a.index - b.index` 兜底（`local-ai.ts:2524`、`2260`、`2284`）。

### 4.4 队友侧辅助目标

| 场景 | 选择函数 | 口径 |
| --- | --- | --- |
| 给牌 | `bestGiftTargetByNeed`（`ai-synergy.ts:150-161`，`gift_need_model` 默认开） | `cardNeedScore` + 配合权重 + 空手 +4 − 手牌×0.5；< −50 视为无人可给 |
| 需求分 | `cardNeedScore`（`ai-synergy.ts:108-147`） | 主帅 12 + 缺牌 6/张 + 失血 4/点 + `cardFit×3` + 桃酒 20/10 + 闪 10/8 + 装备缺位 10/已装备 −6 + 连弩 12 + 花色 `suitAffinity/2`；空手队友 −80 |
| 解队友延时 | `local-ai.ts:2250-2256`（拆）、`:2303-2310`（顺） | 固定 `BASE_SCORE + 30` |
| 青囊 | `pickQingnangPlan`（`general-playbook.ts`）→ `local-ai.ts:1245-1253` | 友方 30 + 主帅 16 + 每失血 4 + `tempo.defense` |
| 南蛮/万箭方向 | `pickDirection`（`ai-mcts.ts:301-308`） | 由阵营与座位决定 |
| 桃园/五谷 | `local-ai.ts:1172-1186` | 只比双方失血总量；五谷还要求我方人数 ≥ 敌方 |

**配置依据**：优先级 `ai-objective.ts:75,88,103,117,128`；目标座位加分 `ai-objective.ts:37`；
集火加分 `focusBias = 12`（`local-ai.ts:1105`）；序列系数 `local-ai.ts:997`；
目标分权重与 `TARGET_SCALE` `ai-policy.ts:24,185-199`；威胁度 `ai-taunt.ts:371-374`；给牌需求分 `ai-synergy.ts:108-147`。
以上全部**未登记**（详见 §8.3-B），只有 `PASS_SCORE` / `NEGATE_THRESHOLD` 可被补丁改。

---

## 5. ④ 出牌顺序：报价 → 门槛 → 计划 → 排序 → 搜索 → 执行

**入口**：`aiPlayOne`（`local-ai.ts:895-3526`），全流程 19 步（02 §1 的表格仍准确，本文只列决策相关的六步）。

### 5.1 候选分：唯一的报价入口 `offer()`

```text
preset = presetPriority(key)                                   # skill:*→60, jiaozhao:*→内层牌名分, equip_*→30
boost  = objective.sequence.indexOf(key) ≥ 0
         ? round(priority × 0.25 × max(0.4, 1 − 0.1×at)) : 0  # 0..30
killBoost   = killWindow && KILL_OFFER_KEYS.has(key) ? +120 : 0
killPenalty = killWindow && key.startsWith('equip_') ? −120 : 0
immediate = estimateAction({preset, gain, risk, strategic}) .immediate
```

- `offer` 定义：`local-ai.ts:990-1013`；`KILL_OFFER_KEYS`：`:151-157`（**21 个键**）；`KILL_WINDOW_BOOST=120`：`:160`。
- `estimateAction`：`ai-policy.ts:405-407`，`immediate = preset + gain − risk + strategic`。
- 静态层次（`BASE_SCORE`，`ai-policy.ts:27-47`）：
  无中 90 > 铁索重铸 78 > 乐 70 / +1 马 70 > 顺 65 / 兵粮 65 > 拆 60 = 技能兜底 60 > 决斗 55 > 杀 50 / 火攻 50 > 南蛮/万箭 45 > 五谷/借刀 40 > 桃园 30 > 酒 15 > 桃 10。
- 装备另用 `EQUIP_BASE`（`ai-policy.ts:50-68`）+ `equipmentScore` 动态项（`:281-319`）。

### 5.2 门槛 `PASS_SCORE` 动态化（`local-ai.ts:3156-3185`）

```text
handOverflow = max(0, 手牌 − 手牌上限)
basePass = handOverflow > 0 ? max(0, 20 − handOverflow×6)
                            : 20 + slackBias − kongchengPressure
slackBias        = min(3, 余量)×1.5   # 仅 hand_pressure_slack，默认关（400 局 A/B 无效果，:3163-3164）
kongchengPressure = 手牌数×4（≤2 张，空城且 keep_skill_model 开，:3171-3175）
passScore = thresholdFor(dc, 'PASS_SCORE', basePass)    # 补丁可覆盖
```

`viableActions` 用 `score >= threshold`（`ai-policy.ts:460-462`）；`viable` 为空 → `endDecision(..., 'PASS', ...)` 并结束阶段（`:3182-3185`）。

### 5.3 计划与排序

```text
choosePlan: 每条线取前三 total = s0 + 0.85s1 + 0.7s2，顺序 burst→control→value→defense，严格大于才换线
ranked    : final = turnValueOf(immediate, plans, peers) + (plans.includes(plan) ? PLAN_BONUS(4) : 0)
turnValueOf: immediate + 0.35 × (同线更低分的至多三个 0.85/0.7/0.55 + 异线最高 0.5)
```

- `choosePlan` `ai-policy.ts:369-386`；`turnValueOf` `:439-457`；排序 `local-ai.ts:3186-3197`。
- 强制规则 `forcedPlayRule` 可把指定候选提到最前并绕门槛（`local-ai.ts:3198-3206`，`ai-variant.ts:300-302`）。

### 5.4 搜索层（默认开启，只做微调）

| 层 | 开关 | 改写条件 | 位置 |
| --- | --- | --- | --- |
| 宏动作 PIMC | `macro_pimc` 默认 true | 领先第二名 ≥ `MACRO_MARGIN=8` | `local-ai.ts:3219-3422`；`ai-pimc.ts:212` |
| 宏线代表 | `macro_rep_topk` 默认 true | 每线 2 个、落后本线 12 分内；斩杀窗口强制放行 4 条 | `local-ai.ts:3231-3244` |
| 序贯停机 | `macro_sequential` 默认关 | 每 8 个世界检查一次 | `ai-pimc.ts:284` |
| 单步前瞻 | `play_rollout` 默认关 | 中位数改写 | `ai-mcts.ts:326-329` |
| 价值先验 | `value_prior` 默认关 | 胜率差 ≥0.002 | `ai-mcts.ts:331-333` |

推演分→规则分：`macroScore(prior, median) = prior + clamp(median/10, ±20)`（`ai-pimc.ts:200-209`），叶分量纲 `LEAF_SCALE=400`（`ai-value.ts:183`）。

### 5.5 执行与重入

`ranked` 逐个 `run()`，引擎拒收就试下一个（`local-ai.ts:3492-3525`）；成功即 `return`，`aiAct` 重新进入本函数。
**任何一步失败都不会回滚已花的资源**，这是「报价阶段必须先做合法性预检」的原因（`:914-945`）。

**配置依据**：`BASE_SCORE` / `EQUIP_BASE` `ai-policy.ts:27-68`；`PASS_SCORE` / `PLAN_BONUS` 登记在 `ai-config.ts:39,43`
（可校验、可被补丁改）；`macro.*` `ai-pimc.ts:200-284` 与 `search.*` `:317-339` 已登记；
斩杀加成 `local-ai.ts:160` 与目标序列系数 `:997` **未登记**。

---

## 6. ⑤ 技能发动：主动侧报价 + 触发侧确认 + 选项/目标/选牌

### 6.1 三个入口

| 层 | 入口 | 决策对象 | 失败默认 |
| --- | --- | --- | --- |
| 主动报价 | `aiPlayOne`（`local-ai.ts:895`） | 出牌阶段发哪个主动技 | 低于 `PASS_SCORE` → 不发动 |
| 触发确认 | `respondSkillActivateConfirm`（`ai-respond-branches.ts:154-1277`） | 引擎问「是否发动」 | **`decline`**（`:164`） |
| 选项/子提示 | `pickSkillOption`（`ai-skill-option.ts:74-89`）→ `respondChooseTarget`（`:1280`）/ `respondSkillPickCard`（`:2367`）/ `respondSkillInteractions`（`:3284`） | 选项、目标、弃哪张 | 无 `decline` 时取第一个选项（`ai-skill-option.ts:98-104`） |

`respondSkillActivateConfirm` 的四段结构：

```text
payload.action = 'decline'                          # :164
if (ctx.options?.length) return pickSkillOption(…)  # :167-171（提前返回，见 §9.3-M13）
if (skillId === '…') …                              # 约 60 条散装 if（:174-503）
if (aiAutoConfirm.has(skillId)) return 'confirm'    # 约 60 个白名单 id（:269-308）
switch (skillId) { … default: break }               # 约 50 个 case（:504-1277）
```

**两条都不命中 = 永远 decline**。而引擎侧 `game-actions/**` 会发问的询问 id 有 347 个（03 §5.1 的扫描口径），
AI 侧只覆盖到 104 个确认 / 65 个选目标 / 31 个选牌，**102 个询问在五个 handler + `aiPlayOne` 里都找不到字面量**
（计数来自 03 §5.1 的扫描；本文复核了 `respondSkillActivateConfirm` 的四段结构与 `OPTION_HINTS`）。

### 6.2 主动技报价的五道闸

1. 合法性：`skillUseInfo(...).usable`（`local-ai.ts:940-945`）；
2. 前置：`onceUsed` / `limitedUsed` / `knowsSkill` / `kingdomOf` / `skillKingdomAllowed` / `skillBlockedReason`（`:970-972`）；
3. 基础分：字面量，多数 30–66（约 120 处内联）；
4. 目标/代价修正：`terms()` 走 `targetScore`，代价常按 `keepValue` 扣，卖血反噬 `damageBackfire×0.5`（`:1199`）；
5. 统一后处理：`offer` 的目标层/斩杀加成 → 门槛 → 计划 → 排序 → 搜索。

### 6.3 选项层：专用分支 + 语义兜底

```text
pickSkillOptionRaw
├─ 约 120 个 skillId 专用分支（ai-skill-option.ts:116-963）
└─ default → decideUnregisteredSkill(options, {hp,maxHp})   # :964-972
       └─ scoreSkillOption：10 条正则取绝对值最大者；全部 ≤0 则放弃（ai-skill.ts:66-105）
```

`OPTION_HINTS`（`ai-skill.ts:47-58`）：摸牌 +8、回复 +10、桃 +12、伤害 +10、杀 +9、穿透 +7、上限 +4、
沉底 −2、交牌 −4、失去体力 −6（`hp ≤ 2` 再 −6）。**没有** `gain/获得`、`confirm/发动`、`swap/交换`、`peek/观看` 四类。

### 6.4 改判（`JUDGE_INTERVENE`）

唯一入口 `ai-respond-branches.ts:3935-4042`：`wantSuit()` 判断哪种花色有利（`:3948-3974`）→ 已有利则放弃（`:3980-3984`）→
鬼才/缓释不为敌方改判，鬼道可改任意（`:3989-3997`）→ 代价上限 `maxKeep = 90/80`（`:4007`）→ 选代价最低且花色合适的牌。
`wantSuit` 的 `switch` 只列 `ganglie/tieqi/eight_trigrams/luoshen/leiji`，其余判定走 `default: return false`。

**配置依据**：本节**没有配置表**——主动报价分是 `aiPlayOne` 内的字面量（`local-ai.ts:1188-3133`）；
确认分支是 `ai-respond-branches.ts:174-1277` 的 `if`/`switch`；白名单是 `:269-308`；
选项语义表是 `ai-skill.ts:47-58`。`SKILL_SCORE`（`local-ai.ts:397`）不是发动权重，它只用于选将 base。

---

## 7. ⑥ 手牌管理

### 7.1 保留价值 `keepValue`

```text
keepValue(card, subject?) = contextualKeepValue(card, subject ?? keepCtx.self, keepCtx)
  base                = staticKeepValue(card)                ai-keep-context.ts:63-71
  + applyKeepContext(...)                                    :152-186
  + skillKeepDelta(card, subject)        # keep_skill_model，白名单 5 条   ai-keep.ts:35-56
  + situationalKeepDelta(...)            # 仅自己：无懈 +12 / 闪 +6      ai-keep.ts:101-106
  + duplicateKeepDelta(card, hand)       # 第 2 张起 −9（桃 −5、酒 −6），下限 −24
  + keepTieBreak(card)                   # 花色/点数微扰
```

静态底价：桃 100、闪 90、杀 80、酒 55；装备 40+8×射程 / 八卦 95 / 仁王 90 / 藤甲 72 / 狮子 66 / −1 马 70 / +1 马 68；
锦囊 无懈 92、无中 90、顺手 78、拆桥 76、乐 76、兵粮 74、决斗 72、南蛮万箭 70、火攻 64、铁索 64、借刀 58、闪电 56、默认 70。

情境修正（`ai-keep-context.ts:164-184`）：桃 残血且全队 ≤1 +8 / 满血且 ≥2 −12；闪 `hp≤2` +8、`hpPressure≥0.9` +10、
`<0.4 且 hp≥3` −14；杀 斩杀窗口 +23；酒 斩杀 +18 / 残血 +12；防具/坐骑/武器 受压或斩杀 +3..+6。

### 7.2 代价支付与弃牌

| 行为 | 口径 | 位置 |
| --- | --- | --- |
| 弃牌阶段 | `keepValue + suitAffinity + discardContextDelta`，升序弃 | `local-ai.ts:3871` |
| 弃牌补丁 | veto/priority 改分；张数不够时被 veto 的仍会弃 | `local-ai.ts:3909-3930` |
| 找最便宜牌 | `lowestValueCards` / `lowestValueCardsWithEquip`、`junkCardIds`（`<60`） | `local-ai.ts:349-394` |
| 重复上限 | 桃>2 / 闪>3 / 杀>3 → `surplusCardIds` | `local-ai.ts:373-385` |
| 制衡 | `junkCardIds ∪ surplusCardIds` 截 3 张 | `local-ai.ts:1257-1258` |

### 7.3 响应存货

- 出闪：先看八卦（`ai-respond-branches.ts:2939-2950`），再看留闪模型 `dodgeHoldValue`（`ai-forecast.ts:453-542`）；
- 选闪/选杀：`pickDodge`（`ai-respond-helpers.ts:218-243`）/ `pickSlash`（`:265-281`），转化牌按 `keepValue` 最低取，武圣红牌要求 `≤70`；
- 求桃：`planPeachSave`（`ai-respond-helpers.ts:472-495`）只救同阵营，按成本表 `bestSaveMethod`（`:375-466`）让最便宜的人付；
- 无懈：`negateScore` 分级（`ai-policy.ts:342-358`）+ `NEGATE_THRESHOLD=45` + 付款人「谁无懈多谁先付」（`ai-respond-helpers.ts:501-518`）。

**配置依据**：留牌开关 `keep_skill_model` / `keep_duplicate_decay`（`ai-keep-context.ts:97-98`，默认开）；
底价与情境修正 `ai-keep-context.ts:63-71,152-186`；技能白名单 `ai-keep.ts:35-56`；重复衰减 `ai-keep.ts:72-79`；
花色偏好 `ai-synergy.ts:50-64`；求桃成本 `ai-respond-helpers.ts:375-466`。
其中 `tendency.*` 是**唯一登记过的留牌类参数**（`ai-config.ts:69-86`），但它只喂对手推断（`ai-memory.ts:283`），不喂自己的 `keepValue`。

---

## 8. 配置清单

### 8.1 已登记进 `ai-config.ts` 的参数（唯一有区间校验的一组）

`ai-config.ts:37-98`，由 `validateAiConfig`（`:101-123`）在 `_checks-ai.ts:1728-1729` 跑。

| 名称 | 值 | 定义处 | 区间 | 谁改它 |
| --- | --- | --- | --- | --- |
| `policy.pass_score` | 20 | `ai-policy.ts:18` | 5–60 | 门槛/补丁 `PASS_SCORE` |
| `policy.negate_threshold` | 45 | `ai-policy.ts:20` | 10–90 | 无懈门槛 |
| `policy.plan_bonus` | 4 | `ai-policy.ts:22` | 0–20 | 同计划加分 |
| `value.leaf_scale` | 400 | `ai-value.ts:183` | 100–2000 | 推演叶分换算 |
| `macro.unit` / `macro.clamp` | 10 / 20 | `ai-pimc.ts:200/203` | 1–100 / 1–200 | 关系：`clamp = leaf_scale/(2×unit)` |
| `macro.margin` / `rep_spread` / `sequential_floor` | 8 / 12 / 8 | `ai-pimc.ts:212/215/284` | 0–100 | 搜索改判阈值 |
| `search.expectimax_branches` | 2 | `ai-pimc.ts:339` | 1–8 | 对手响应分支 |
| `search.node_cap.simple/complex` | 1800 / 3840 | `ai-pimc.ts:317-322` | 100–100000 | 节点预算 |
| `deck.size` | `DECK_SIZE` | `deck-meta.ts` | 104–208 | 推断分母 |
| `tendency.clamp.min/max` | 0.75 / 1.6 | `hand-tendency.ts` | 0.1–1 / 1–3 | 对手留牌倾向 |
| `tendency.<skill>.<card>` | 各 1.1–1.35 | `hand-tendency.ts:27-94` | 0.5–2 | 同上（**只喂推断**） |
| `value.weight.*` | 8 个权重 | `ai-value.ts:22` | −1..1 | 价值先验 |

**这张表里没有一条属于选将、目标层、技能报价、留牌底价**。`ai-variant.ts:14-16` 只允许覆盖 `PASS_SCORE` / `NEGATE_THRESHOLD`。

### 8.2 全量表：文件 | 作用 | 谁读它 | 关键字段 | 修改影响

| 文件 | 作用 | 谁读它 | 关键字段（行号） | 修改影响 |
| --- | --- | --- | --- | --- |
| `local-match.ts` | 建局、池、序列、座次、起手 | 引擎 / AI 驱动 | `slice(0,16)`(55)、`PICK_SEQUENCE`(78-81)、`pickStep`(106-132) | 改池大小会同时改变抓将/布阵复杂度与位置项权重 |
| `ai-draft.ts` | 让先、抓将评分、布阵入口 | `local-ai.ts:3945` | `draftScore`(67-90)、`scoreGeneral`(116-130)、`decidePickYield`(171-188)、布阵(250-283) | 选将全部策略；无配置层 |
| `general-meta.ts` | 5 类定位 + 武将级协同 | `compositionBonus`、`ai-strategy`、`rolesOf` | `GENERAL_ROLES`(8)、`rolesOf` 缺省 `['core']`(188-190)、`SYNERGY`(200)、`synergyWeight`(365-367) | 补位判定与「对手核心」；缺口数见 `auditGeneralTables()` |
| `position-roles.ts` | 7 类位置定位 + 座位先验 | 位置评分 | `ROLE_TRAITS`(41)、`POSITION_ROLE_BY_ID`(55)、`SLOT_OVERRIDE`(413)、`ROLE_SLOT_BIAS`(463) | 布阵与抓将位置项；全池覆盖 |
| `position-score.ts` | 位置分与布阵枚举 | `ai-draft.ts:263`、`counterBonus` | `POSITION_WEIGHTS`(204)、`POSITION_TRAIT_SCALE`(231)、`POSITION_BASE`(232)、`total`(300)、`rankDeployments`(367)、`pickValue`(436) | 直接改布阵结果；改错无断言 |
| `local-ai.ts` | 出牌主流程、候选报价、弃牌、响应分派 | `aiAct`/`aiRespond` | `SKILL_SCORE`(397)、`FLANK_SKILL_SCORE`(529)、`COMMANDER_FIT`(544)、`KILL_OFFER_KEYS`(151)、`offer`(990)、`aiPlayOne`(895)、`aiAct`(3939) | 影响面最大；约 120 处技能报价字面量都在这 |
| `ai-policy.ts` | 基础分、目标分、排序分、门槛、计划 | 全链路 | `PASS_SCORE`(18)、`NEGATE_THRESHOLD`(20)、`PLAN_BONUS`(22)、`TARGET_SCALE`(24)、`BASE_SCORE`(27)、`EQUIP_BASE`(50)、`Tempo`(88)、`matchTempo`(102)、`targetScore`(185)、`enemyRankScore`(220)、`reachableFocus`(237)、`negateScore`(342)、`choosePlan`(369)、`turnValueOf`(439) | 改符号/量级直接改打法；`targetScore` 无断言 |
| `ai-objective.ts` | 目标层五档优先级 | `local-ai.ts:1070` | 优先级(72/88/103/117/128)、`OBJECTIVE_TARGET_BONUS`(37) | 目标层全部策略；序列写死 |
| `ai-strategy.ts` | 集火/压力/攒牌 | `local-ai.ts:948` | 窗口(16-18)、`enemyRankScore` 调用(121-136)、`enemyCarryIndex`(139-151) | 改事件窗口会改变集火接力灵敏度 |
| `ai-respond-helpers.ts` | 抓将修正项 + 响应候选 | `ai-draft`、响应层 | `synergyBonus`(70)、`denialBonus`(77)、`compositionBonus`(87)、`counterBonus`(105)、`RIVAL_STEP_WEIGHT`(113)、`CORE_*`(124-127)、`slashTargetValue`(142)、`rankEnemies`(176)、`bestSaveMethod`(375)、`negateOptions`(501)、`takeAoeDamageByChoice`(626) | 抓将四项与响应目标分都在这里，彼此量纲不统一 |
| `ai-taunt.ts` | 威胁度/嘲讽向量 | `enemyRankScore`、`targetScore` | `GENERAL_TAUNT`(53-237)、`threatLevel`(371-374)、`tauntScore`(363)、`identityValue`(345) | `threatLevel` 直接进 +12×threat；后两者不接决策 |
| `ai-memory.ts` | 猜牌与对手计划 | 目标层/出牌层 | `guessHand`(275-345)、`knownHand`(50-61)、`handDodgeChance`(348-350)、`enemyPlans`(546) | `threat` 决定目标层 `limit-enemy-next` 是否触发 |
| `ai-skill.ts` | 选项语义表 + 死规则层 | `ai-skill-option.ts:964` | `DECLINE_ACTIONS`(41)、`OPTION_HINTS`(47-58)、`scoreSkillOption`(66)、`decideUnregisteredSkill`(85)、`SKILL_RULES`(165-188)、`decideSkill`(193) | 语义表一改就改所有未登记技能的生死 |
| `ai-skill-option.ts` | 约 120 个选项专用分支 | `respondSkillActivateConfirm` | `pickSkillOption`(74-89)、`safeSkillFallback`(98-104)、default(964-972) | 未覆盖技能的兜底行为 |
| `ai-respond-branches.ts` | 确认/选目标/选牌/改判 | `aiRespond` | 默认 decline(164)、options 提前返回(167-171)、`aiAutoConfirm`(269-308)、`switch`(504-1277)、`respondChooseTarget`(1280)、`pindent_pick`(2436-2442)、`JUDGE_INTERVENE`(3935-4042) | AI 的「技能是否会发动」几乎全在这一个文件 |
| `ai-keep-context.ts` | 保留价值主链 | 全部代价/弃牌/响应 | `staticKeepValue`(63)、`buildKeepContext`(94)、`applyKeepContext`(152)、`keepValue`(188)、`contextualKeepValue`(194) | 改底价会同时改弃牌、代价、无懈/求桃决策 |
| `ai-keep.ts` | 技能/重复/情境修正 | `contextualKeepValue` | `skillKeepDelta`(35-56)、`duplicateKeepDelta`(72-79)、`keepTieBreak`(85) | 白名单只有 5 条规则 |
| `hand-tendency.ts` | 对手留牌倾向 | `ai-memory.ts:283`、`ai-determinize.ts:88` | `TENDENCY_CLAMP`、`TENDENCY_RULES`(27-94) | **只影响猜对手**，不影响自己留牌 |
| `ai-damage.ts` | 卖血收益与伤害价值 | `slashTargetValue`、AOE 响应 | `damageAppetite`(13-55)、`damageSeverity`(158-169) | 卖血将的「该不该吃伤害」 |
| `ai-synergy.ts` | 给牌/花色/反噬 | 响应层、留牌层 | `hasSkillOf`、`suitAffinity`(50-64)、`damageBackfire`(79-89)、`cardNeedScore`(108-147)、`bestGiftTargetByNeed`(150-161) | 给牌与代价支付的花色口径 |
| `ai-forecast.ts` | 命中率/留闪/AOE 预测 | 出牌层 | `predictSlash`、`dodgeHoldValue`(453-542)、`predictAoe`(163) | 与 `lethal.ts` 的斩杀口径需一致 |
| `general-archetypes.ts` | 8 大类 + 副标签多值 | **仅检查**（`_archetypes-check`、`_position-check`） | `ARCHETYPES`(12-40)、副标签(79-81) | AI 完全不读；改它不改变任何对局行为 |
| `general-tables.ts` | 表缺口审计 | `_checks-ai.ts:1763` | `auditGeneralTables`(32-43) | 只守「不错键 + 缺口不扩大」 |
| `ai-variant.ts` | 补丁层与实验开关 | `local-ai`、`ai-audit` | `THRESHOLD_NAMES`(14-16)、`applyPatchToOptions`(230-297)、`fallback` 用模块常量(267)、`thresholdFor`(405-413) | A/B 归因正确性 |
| `ai-audit.ts` | 决策留痕 | 复盘/审计 | `isInteresting` 用模块 `PASS_SCORE`(410-425) | 与补丁门槛不同步（§9.4-L10） |
| `scripts/audit/screen.mjs` | 离线筛选分类 | audit pipeline | `PASS_SCORE=20`(9)、`passCut`(60) | 源码门槛一改，复盘归因错位 |
| `checks/engine/_mistakes.ts` | 失误分类 | `selfplay:*`、检查 | `KILL_KEYS`(40-51)、`currentDamage≥2`(105)、`reason.includes('斩杀')`(134) | 只影响统计，不影响对局 |

### 8.3 两类结构性问题

#### A. 配置了但不生效（算了不用 / 有开关无消费 / 有表无调用）

| 配置或符号 | 定义处 | 本应影响 | 实际消费者 | 结论 |
| --- | --- | --- | --- | --- |
| `Tempo.hold` | `ai-policy.ts:89,116,121`；累加 `local-ai.ts:1090` | 留牌/蓄爆意愿 | **无** | 死字段：对手攒牌、主帅低血都不会抬高留牌意愿 |
| `Tempo.aggressive` | `ai-policy.ts:89,111` | 先手激进度 | **无** | 死字段（`local-ai.ts:1045` 另算了一份局部 `aggressive`） |
| `tendency.*`（已登记） | `hand-tendency.ts:27-94` | 自己的留牌偏好 | 仅 `guessHand`(`ai-memory.ts:283`) 与 `ai-determinize.ts:88` | 登记了、方向反了：只用于猜对手 |
| `keep_skill_model`（默认开） | `ai-keep-context.ts:97` | 按技能调整留牌 | `skillKeepDelta` 只有 5 条白名单 | 开关有效但覆盖面≈0（苦肉/集智/龙魂/火计/看破） |
| `PositionContext.pickStep` | `position-score.ts:34` | 首抓/末抓折扣 | **无**（全文件只此一处） | 死参数；调用方仍在认真传值（`ai-draft.ts:81,259`） |
| `scoreGeneralForRole` + `COMMANDER_FIT` / `FLANK_SKILL_SCORE` / `PRESSURE_COMMANDERS` / `SUPPORT_COMMANDERS` | `ai-draft.ts:132-150`；`local-ai.ts:529,544` | 主帅/前锋适配 | **无调用点**（仅 `local-ai.ts:62` 导入） | 4 张表 + 1 个函数是死的 |
| `SKILL_RULES` / `SKILL_RULE_BY_ID` / `decideSkill` | `ai-skill.ts:165-197` | 强袭/势斩的时机规则 | **仅检查**（`_checks-ai.ts:1502-1508`） | 引擎内死代码，且与内联报价判据不一致 |
| 承启偏好顺序 | `ai-respond-branches.ts:496-502` | 挑锦囊的优先级 | **不可达**（`:167-171` 提前返回） | 配置写了但永远走不到 |
| `enemyCarryIndex` | `ai-strategy.ts:139-151` | 对手核心识别 | **无** | 死字段（「对手核心」在链路里不存在） |
| `teamCommitment` | `ai-strategy.ts:170` | 集火接力 | 仅检查 | 决策层零消费 |
| `deckInfo().dodgeThin/slashThin` | `ai-policy.ts:145-164`；`local-ai.ts:1091` | 牌堆密度 | **无**（`deck` 变量无读取） | 死计算 |
| `damagePotential` | `local-ai.ts:1042` | 复盘/贴延时 | **无** | 每回合白跑一轮斩杀评估 |
| `general-archetypes.ts` | 全文 | 选敌/留牌按定位 | **仅检查** | 多值标签未接入 AI |
| 斗地主 `rivalPicked` | `landlord-draft.ts:99,101` 传 `[]` | 抢对手搭档 | `denialBonus`/`counterBonus` 恒 0 | 配置项在模式里被抹掉 |
| 模式抓将 `ctx` | `landlord-draft.ts:99,101`、`pair-draft.ts:50,100` 不传 `ctx` | 冷暖口径 | 落到 `COOL` + `pickStep=0`（`ai-draft.ts:77,81`） | 位置项按冷方计价 |
| 补丁 `fallback` 门槛 | `ai-variant.ts:267` 用模块 `PASS_SCORE` | 补丁把门槛调到 30 后仍按 20 判断 | 未走 `thresholdFor` | 补丁空过 |
| `PositionScore.faction` | `position-score.ts:321` 恒 0 | 阵营修正 | **无** | 死字段 |

#### B. 代码写死、无处可配（按影响面排序）

| 参数 | 位置 | 值 | 为什么该可配 |
| --- | --- | --- | --- |
| 目标层优先级 | `ai-objective.ts:75,88,103,117,128` | 120/105/100/95/85/75/55 | 目标层全部策略，却无法 A/B |
| 目标序列系数 | `local-ai.ts:997` | 0.25、`max(0.4, 1−0.1×at)` | 决定「目标层到底有多大力」 |
| `OBJECTIVE_TARGET_BONUS` | `ai-objective.ts:37` | 8 | 目标层唯一进动作分的通路 |
| 斩杀窗口加成/装备惩罚 | `local-ai.ts:160,1003,1007` | ±120 | 一次性覆盖所有非伤害动作，正确性依赖 `BASE_SCORE` |
| 斩杀键表 | `local-ai.ts:151-157` | 21 键 | 与 `_mistakes.ts:44-49` 双份维护 |
| `focusBias` | `local-ai.ts:1105` | 12 | 集火加权的第二份拷贝 |
| `targetScore` 全权重 + `TARGET_SCALE` + clamp | `ai-policy.ts:24,185-199` | 100/30/20/12/10/15/25/20/30；0.15；[−10,28] | 无断言、无区间，改错不可见 |
| `enemyRankScore` 全权重 | `ai-policy.ts:220-231` | 40/12/6/35/4/4/10 | 只有 5 条相对比较断言 |
| `BASE_SCORE` / `EQUIP_BASE` / `equipmentScore` | `ai-policy.ts:27-68,281-319` | 见上 | 整条出牌顺序的骨架 |
| `matchTempo` 增减 | `ai-policy.ts:108-131` | ±30/±20/±15/±10/±6 | 回合气质 |
| 压力/攒牌修正 | `local-ai.ts:1084-1114` | +10/+8/+8、`incoming×8` | 与 tempo 同源但分散 |
| 技能报价基础分 | `local-ai.ts:1188-3133` | 约 120 处 30–66 | 技能强弱的唯一表达 |
| 留牌底价 | `ai-keep-context.ts:63-71` | 100/90/80/55/… | 弃牌、代价、无懈、求桃共用 |
| 重复衰减 | `ai-keep.ts:77-78` | −5/−6/−9，下限 −24 | 与 `surplusCardIds` 冲突 |
| 废牌阈值 | `local-ai.ts:390,1343,1352,1601,1632,2985` | `<60` / `≤70` | 同义阈值散落 6+ 处 |
| 重复计数上限 | `local-ai.ts:379-381` | 桃 2 / 闪 3 / 杀 3 | 制衡专用 |
| 拼点权重 | `ai-respond-branches.ts:2439` | 点数×6 − keep×0.8 | 两种技能共用，无依据 |
| 改判代价上限 | `ai-respond-branches.ts:4007` | 90 / 80 | — |
| 求桃成本表 | `ai-respond-helpers.ts:375-466` | 100/46/106/74/… | 团队付账顺序 |
| 卖血曲线 | `ai-damage.ts:168`、`ai-respond-helpers.ts:631` | `14×(1−0.45×appetite)`、AOE 阈值 9 | 卖血将生死判定 |
| 选项语义表 | `ai-skill.ts:47-58` | 10 条正则 | 未登记技能的实际行为 |
| 抓将各系数 | `ai-draft.ts:88,128`；`ai-respond-helpers.ts:94-96,109,113` | 0.5 / −6 / +14 / −3 / 1.5 / 0.4 | 选将全部策略 |
| 让先常量 | `ai-respond-helpers.ts:124-127` | 60/12/5/4 | 让先判定 |
| 位置权重 | `position-score.ts:204,231,232`；`position-roles.ts:413,463` | 六座位×8 维、0.85、4/4.5/… | 布阵结果 |
| 威胁度换算 | `ai-taunt.ts:371-374` | `1 + active×0.018 − health×0.008` | 进 +12×threat |
| `GENERAL_TAUNT` | `ai-taunt.ts:53-237` | 183 条手工值 | 威胁度底座 |
| `SKILL_SCORE` | `local-ai.ts:397-527` | 283 条 | 抓将 base 主要来源 |

---

## 9. 缺陷清单（按严重度）

### 9.1 评级口径与再评级说明

任务口径：**高 = 导致对局负收益或规则误判；中 = 策略不佳；低 = 一致性 / 可维护性**。

前序文档把「关键权重不可配置」「无断言覆盖」标为高（02-D04/D05、01-D09）。本文按任务口径**降为低**：
它们不改变任何一局的结果，只改变「改错了能不能被发现」。差异在下表逐条标出，避免读者以为结论冲突。

| 本文编号 | 前序编号 | 前序评级 | 本文 | 差异原因 |
| --- | --- | --- | --- | --- |
| H1 | 03-D06（+03-D02 部分） | P1 | 高 | 一致 |
| H2 | 03-D01 | P1 | 高 | 一致（技能白板 = 系统性负收益） |
| H3 | 03-D02 | P1 | 高 | 一致 |
| H4 | 02-D01 | 高 | 高 | 一致 |
| H5 | 02-D02 + 02-D03 | 高 | 高 | 合并（同函数、同后果） |
| H6 | 01-D04 | — | 高 | 规则误判 |
| H7 | 01-D05 | — | 高 | 与文档公式冲突 + 结果可证伪 |
| H8 | 02-D12 | 中 | **高** | 该场景下整轮不出杀，是负收益而非「策略不佳」 |
| M1 | 01-D03 | — | 中 | 策略退化 |
| M2–M18 | 见 §9.3 各行 | 前序标 P1/P2 或「中」 | 中 | 均为策略退化：技能会发动但选得差、模式口径被抹平、留牌与统计口径分裂 |
| L1–L15 | 见 §9.4 各行 | 前序多标「高/中」 | 低 | 不影响单局结果，只影响「改错了能不能被发现」与复盘归因 |

复现符号：`▶` 表示本文实测过（探针或检查），`▷` 表示仅代码可定位。

---

### 9.2 高

#### H1 【御策】通用回退必然让敌方回血（▶ 确定性复现）

- **现象**：AI 攻击满宠时，每次受伤都主动选择「令满宠回复 1 点体力」，把这一刀的伤害白送。
- **成因**：引擎在 `damage.ts:1021-1041` 向**伤害来源**发问，选项为 `discard`（弃一张不同类别牌）/ `heal`（令满宠回 1 血）。
  AI 无 `manchong_yuce` 分支 → `respondSkillActivateConfirm` 走 `:167-171` → `pickSkillOption` default → `ai-skill.ts:47-58`：
  `discard 弃置一张不同类别的牌` 不命中任何正则 = 0，`heal 令【满宠】回复1点体力` 命中 `heal|回复` = +10 → 选 `heal`。
- **证据**（§12.3 探针 B 原文输出）：
  ```
  御策选项 discard = 0
  御策选项 heal = 10
  御策决策 = {"fire":true,...,"option":"heal","score":10,"reason":"回复"}
  ```
- **附带矛盾**：`ai-damage.ts:133` 给御策记了 `+5` 受伤收益（即「打御策有额外收益」），但响应侧选择让它回血——同一份语义表在两处给出相反结论。
- **建议**：给 `manchong_yuce` 加一条选项分支：`yuceOwnerIndex` 属于敌方 → 选 `discard`；无合适牌可比时才 `heal`。这是**唯一确定的负收益**且改动最小。
- **检查关系**：`_checks-skills-2.ts:199` 只断言「引擎会发问」，不断言 AI 选什么；`_pending-coverage-check` 会把 `control.ts:135` 的引擎分支算作「已覆盖」→ 永不报警。

#### H2 触发技默认 `decline`，102 个询问没有 AI 分支（▷ 代码 + 扫描）

- **现象**：大量时机技（恪守、修好、焚心/竭缘、筑围、慨公、定州、金烬、荐言、秉正、颂词…）在自对弈里 0 次发动，相关武将与白板无异。
- **成因**：`:164` 先写 `payload.action='decline'`，只有命中散装 `if`、`aiAutoConfirm` 白名单或 `switch` 才改；
  三者都不命中就永远放弃。引擎侧 347 个询问 id 中，AI 侧只覆盖 104 确认 / 65 选目标 / 31 选牌，**102 个询问在任何处理器里都没有字面量**（其中 81 个在 03 §5.2 逐条列出，合并成 64 条；另 21 个见 03 §5.4 / §5.5 与 D-05）。
- **证据**：`ai-respond-branches.ts:154-1277`（四段结构）；`aiAutoConfirm` `:269-308`；`switch default: break` `:1273-1275`。
  104/65/31/102 四组计数来自 03 §5.1 的字面量扫描，本文未重跑该扫描（只读复核对见 §12.5 的路径）。
- **诊断可见性**：放弃时只留一条 `{noCandidates:true}`（`local-ai.ts:652-659`），**连「放弃」都没有候选分**，复盘无法统计（§9.4-L14）。
- **建议**：先为 03 §5.2 的 81 个询问（64 条）补最小分支（统一「有正收益就 confirm」），再按收益排优先级；同时把「AI 侧处理器」加入覆盖检查的第六种写法。
- **检查关系**：`_pending-coverage-check` 只保证「引擎有人接」，`if (skillId === …)` 也算处理器 → 对 AI 缺口零覆盖。

#### H3 语义表把纯收益选项判 0（▶ 确定性复现）

- **现象**：`{action:'gain', label:'获得其一张手牌'}`、`{action:'confirm', label:'发动'}`、`swap`、`peek` 全部 0 分 → 不发动。
  「发动/不发动」型询问一律不发动。
- **成因**：`scoreSkillOption` 只接受 `score > 0`（`ai-skill.ts:94`），而 `OPTION_HINTS` 没有 `gain/获得`、`confirm/发动`、`swap/交换`、`peek/观看`。
- **证据**（探针 B）：`gain = 0`、`confirm = 0`、`swap = 0`、`peek = 0`；03 §5.1 统计 200 条真实选项里 106 条 ≤0。
- **建议**：语义表补四类正分，或把 default 改成「未知选项默认取第一个非放弃项」。改完必须给 H1 加回归，否则御策会更倾向 `discard`（正确方向）但仍无保证。
- **检查关系**：无断言；`_checks-ai.ts:1508` 只测 `draw` 这种已命中项。

#### H4 目标层选出的集火对象在【杀】/拆/顺/酒分支被忽略（▷ 代码）

- **现象**：目标层判定「限制下回合威胁最高的人」（`limit-enemy-next`）后，实际出【杀】仍打战略层焦点；
  `PlayTrace` 里 `objective.targetIndex` 与 `chosen` 的目标座位可以对不上。
- **成因**：`preferredTarget`（`local-ai.ts:1080-1081`）只以 +8 进入 `terms()`（`:1097-1099`）；而
  【杀】目标 `focusFoe = slashCandidates.find(index === strategy.focusIndex)`（`:2520`），
  拆的 `disruptFoe`（`:2234`）、`dismantleGain` 的 +1 马加权（`:2242`）、酒是否值得（`:2478`）同样写死 `strategy.focusIndex`。
- **量级对比**：目标层序列加成最高 +30、座位 +8，而单是【杀】的 `focusBias` 就有 12，斩杀 `killBonus` 可达 40+。
- **建议**：把上述四处统一改用 `preferredTarget`（回退逻辑已在 `objectiveFocusIndex` 里）；并在 `PlayTrace` 里记录「目标层说打谁 vs 实际打谁」。
- **检查关系**：`_checks-ai.ts:297-301` 只测「目标层选谁」，不测出牌层是否真的打他。

#### H5 `targetScore` 饱和 + 同一概念三套量纲（▷ 代码）

- **现象**：任何两个「主帅/高威胁」目标同分，`targetScore` 被钳到 28；「低血优先」在出牌层几乎不可见（1.8 分/点），
  在排序层却能有 6 分/点 + 35 的斩杀奖励；「1 血更该打」在【杀】分支又是 +50/+70。
- **成因**：`TARGET_SCALE=0.15` 与 `clamp[−10,28]`（`ai-policy.ts:24,198`）把 raw 压进 190 上限；
  主帅 100 + threat 60 + 失血 36 + 手牌 40 + 斩杀 25 很容易越界。
- **证据**：`raw` 各项 `ai-policy.ts:187-197`；同分兜底 `local-ai.ts:2524/2260/2284` 的 `|| a.index - b.index`（永远打座位靠前的人）。
- **建议**：先统一「目标价值」为单一函数并给每项定上限，再决定是否保留 28 的钳制；`_checks-ai.ts:445` 的「残血目标优先于满血主帅」应改成端到端断言（走 `aiPlayOne`，不只手算 `analyzeStrategy`）。
- **检查关系**：`targetScore` 没有直接断言（§9.4-L3）。

#### H6 三套武将定位口径并存，抓将缺口判定用最旧那套（▷ 代码 + 探针）

- **现象**：两名 3 血辅助会被算成「两个输出位」，于是「缺输出 +14」永不触发；「对手核心」识别退化为「谁血多牌多」。
- **成因**：三套口径——
  1. `GENERAL_ROLES`（5 类，`general-meta.ts:8-186`）→ `compositionBonus`、`ai-strategy` 的 `enemyCarryIndex`、`rolesOf` 缺省；
  2. `POSITION_ROLE_BY_ID`（7 类，`position-roles.ts:55`）→ 位置评分，全池覆盖；
  3. `general-archetypes.ts`（8 大类 + 副标签）→ **AI 不 import**。
  `rolesOf` 缺省返回 `['core']`（`general-meta.ts:188-190`），池内缺登记数量见 `auditGeneralTables()` 与探针 A。
- **证据**（探针 A）：
  ```
  池内缺 GENERAL_ROLES 131 / 缺 POSITION_ROLE_BY_ID 0
  compositionBonus(machao,[xushao,dengzhi]) = 0      # 误判「输出已补齐」
  compositionBonus(machao,[liubei,huatuo])  = 14
  ```
- **建议**：`compositionBonus` 与核心识别切到 `POSITION_ROLE_BY_ID` 或 `general-archetypes`；`rolesOf` 缺省改成不参与缺口判定（`[]` 或 `'unknown'`），避免 131 人静默算作输出/核心。
- **检查关系**：`_checks-ai.ts:1768` 有「定位表缺口不扩大 ≤132」，只封住增量，不纠正口径。

#### H7 布阵完全无视武将强度，且与文档公式不符（▷ 代码 + 探针）

- **现象**：`base` 第一的武将被排进替补；同一武将在抓将阶段（看重 base）与布阵阶段（只看座位适配）价值可以反向。
- **成因**：`ai-draft.ts:263-264` 只把 `positionScore(...).total` 交给 `rankDeployments`，不加 `scoreGeneral`；
  注释（`:260-262`）解释了动机（避免「先挑三个最强的再排位」），但代价是 `docs/design/position-scoring.md:206` 的
  `Σ[Base + PositionScore]` 与实现不符。
- **证据**：探针 A 的全池 base 前三 `dongzhuo(109) / simayi_shen(98) / xuncai_zu(97)`；
  01 附录 A 的 8 人池实测「实际首发 = simayi_shen, lvbu_jie, liubei_shen，dongzhuo 进替补」。
- **建议**：二选一并写清楚：把 `base` 加回布阵分（并给出系数与断言），或改文档、并在 `scoreGeneral` 之外定义「首发强度」以免两阶段反向。
- **检查关系**：`_checks-ai.ts:187-189` 只断言「辅助坐主帅、两名输出占前锋」，不断言 base 必须首发。

#### H8 只用第一张【杀】做「牌 × 目标」配对，整条杀线可失效（▷ 代码）

- **现象**：手牌 `[黑杀, 红杀]`、所有可达目标都挂仁王盾 → 这一轮不出杀，也不会换红杀、也不会用龙胆/武圣补。
- **成因**：`const slash = slashesInHand[0]`（`local-ai.ts:2503`）；`slashTargetValue` 对「黑杀 + 仁王盾」直接返回 −100（`ai-respond-helpers.ts:145`），
  过滤阈值 `> -50`（`local-ai.ts:2516`）→ `slashCandidates` 为空；而龙胆/活墨/武圣/龙怒分支全部以 `!slash` 为前提（`:2583,2595,2612,2627`）。
- **建议**：按「牌 × 目标」配对重试（外层遍历 `slashesInHand`），并把转化杀分支的 `!slash` 条件改为「没有可用普通杀目标」。
- **检查关系**：无断言；`_checks-ai.ts` 的牌序用例都不含混合杀 + 仁王盾组合。

---

### 9.3 中

| # | 缺陷 | 现象 → 成因 → 证据 | 建议 | 前序 |
| --- | --- | --- | --- | --- |
| M1 | `SKILL_SCORE` 覆盖率不足 | `base` 退化为「体力×10 + 技能条数 + 类型」，大量武将的全部技能按 6 分算，同体力同技能数时 base 完全并列，并列取「洗牌后先出现者」（`ai-draft.ts:237` 严格 `>`）→ 探针 A 给出命中率；`scoreGeneral` `ai-draft.ts:116-130` | 优先补池内高频技能；给 `SKILL_SCORE` 加覆盖率断言（与 GENERAL_ROLES 的缺口上限同思路） | 01-D03 |
| M2 | 模式抓将不传 `ctx` | 斗地主/成双落到 `COOL` 与 `pickStep=0`（`ai-draft.ts:77,81`）→ 位置项按冷方计价、无座次概念的模式里仍计位置分；01 实测 16/16 候选分数不同、最大差 5.05 | 显式传 `ctx`，或按模式关闭位置项并注释 | 01-D06 |
| M3 | 斗地主不做对手建模 | `landlord-draft.ts:99,101` 传 `[]`（`:61` 是转发点）→ `denialBonus`/`counterBonus` 恒 0；同文件已收集 `allyPicked`，说明是漏改 | 按 `pick.picked` 收集对手已选 | 01-D07 |
| M4 | 成双没有 `COMMANDER` | `pair-match.ts:206` 全员 `FLANK_A` → `ai-policy.ts:109` 的 `commander` 恒 undefined，`hp ≤ 2` 分支永不生效，`+40` 主帅权重无人吃 | 给成双单独的模式级防守判定，不依赖 `SeatRole.COMMANDER` | 01-D08 |
| M5 | `Tempo.hold` / `aggressive` 死字段 | 赋值 `ai-policy.ts:111,116,121`、`local-ai.ts:1090`，全仓无读取 | 接上留牌惩罚（`holdPenalty` 按 tempo 缩放）或删字段 | 02-D08 |
| M6 | 手牌价值与定位/标签脱节 | `skillKeepDelta` 只 5 条（`ai-keep.ts:35-56`）；`hand-tendency` 只喂猜牌。卖血将不多留桃闪、给牌将不降废牌保留、华佗桃无额外权重 | 把同一张 `tendency` 表用于自己的 `contextualKeepValue` | 03-D09 |
| M7 | 拼点选牌与意图无关 | `ai-respond-branches.ts:2439` 统一 `value×6 − keep×0.8`；不看对手已知手牌、无「知必输时出小牌止损」；陷阵输了会封杀（`local-ai.ts:1033`）却一视同仁 | 按技能收益分「必须赢/可输」，并用 `knownHand` 估胜率 | 03-D12 |
| M8 | `keepValue ≤ 70` 把武器判废牌 | `equipCardValue` 武器 = `40+8×射程`（`local-ai.ts:225`）→ 射程 3 = 64 ≤ 70；6 处技能用它选「废牌」（`:1343,1352,1601,1632,2985`） | 单列「唯一武器」保护，或在 `slotAlreadyMatches` 之外补「同栏无替代」判断 | 03-D13 |
| M9 | 重复牌两套阈值冲突 | 第 3 张桃 = 100−10 = 90（`ai-keep.ts:72-79`，仍高于无中 90 附近），但 `surplusCardIds` 认为「桃>2 即多余」（`local-ai.ts:379-381`）→ 制衡会把 90 分牌换掉 | 统一由一套模型出「多余张」，另一处只读结果 | 03-D10 |
| M10 | 代价支付忽略花色偏好 | 弃牌用 `keepValue + suitAffinity + discardContextDelta`（`local-ai.ts:3871`），但 `junkCardIds`/`lowestValueCards*` 只用 `keepValue`（`:349-394`）→ 华佗红牌、甄姬黑牌会被当代价付掉 | 代价选牌也加 `suitAffinity`（至少对「消耗型」代价） | 03-D11 |
| M11 | 补丁 `fallback` 用未打补丁的门槛 | `ai-variant.ts:267` `bestScore < PASS_SCORE`，真实门槛在 `local-ai.ts:3180` 由 `thresholdFor` 决定；门槛调到 30 时 `bestScore=25` 不会触发 fallback，同时没有候选过 30 → 整阶段空过 | `fallback` 接收 `passScore`，或把判定挪到门槛计算之后 | 02-D09 |
| M12 | 多段询问只覆盖一段 | 笔伐缺选牌/开始确认；挟术缺 `_pick`；明典缺 `_pick`；佐军缺 `_use_next`/`_cleanup`；命名分 `_target`/`_pick`/`_victim` 三种 | 按技能建「询问 id 清单」并纳入覆盖检查；统一后缀命名 | 03-D05 |
| M13 | 带 `options` 提前返回，使读 options 的分支成死代码 | `ai-respond-branches.ts:167-171` 直接 `return pickSkillOption(...)`，而 `:496-502`（承启）、`:786-791`（燃己）在 `switch` 里读 `ctx.options` → 永远到不了；承启的偏好顺序（`:499-500`）是未生效的配置 | 把专用分支前移到提前返回之前，或让 `pickSkillOption` 接受偏好顺序 | 03-D04 |
| M14 | 语义表按英文字串匹配导致误判 | `scoreSkillOption` 用 `${action} ${label}` 做正则（`ai-skill.ts:68`）：`give_none`（不分配）命中 `give` → −4；`tao`/`sha` 也会命中 `taotao`/`shandao` 等以 `sha` 开头的 action（当前有专用分支没暴露） | 匹配 `action` 用精确集合、`label` 用关键词分开处理 | 03-D03 |
| M15 | 无 `decline` 选项时返回字面量 `'decline'` | `ai-skill.ts:100-102`；询问本身没有 decline（必须二选一）时该串不是合法 action → `finishRespond` warn 后改发放弃、仍被拒则强跳（`ai-mcts.ts:194-220`） | 无 decline 选项时取「净损失最小」的非放弃项，或显式返回 undefined 交给上层 | 03-D08 |
| M16 | 集火加权在「可达性」与「目标层」之间分裂 | `preferredTarget` 可能不在射程 → `focusTarget = reachableFocus(...)` 退到 `inRangeFoes[0]`，而 `inRangeFoes` 的顺序来自按战略层焦点排好的 `enemies`（`local-ai.ts:953`）；上马/铁索改变射程后同回合内目标会跳 | 一次决策内固定「有效集火目标」，可达性只在候选层过滤 | 02-D15 |
| M17 | `tauntScore` / `identityValue` 未接入决策 | `ai-taunt.ts:345,363`；`passive`（卖血/难啃）只通过 `damageBackfire` 的另一套粗表（10/8/4）进入排序 → 两套「卖血将不值钱」并存 | 把 `tauntScore` 作为 `enemyRankScore` 的一项（替代/校准 backfire） | 02-D07 |
| M18 | `teamCommitment` / `enemyCarryIndex` 算了不用 | `ai-strategy.ts:139-151,170`；前者仅检查读取，后者零消费 | 接上（`enemyCarryIndex` 可作为目标层兜底优先级）或删除 | 02-D06 |

### 9.4 低（一致性 / 可维护性 / 归因）

| # | 缺陷（现象 · 成因） | 证据 | 建议 | 前序 |
| --- | --- | --- | --- | --- |
| L1 | 目标层/斩杀/排序的数值全写死，不可配置（成因：数值分散在各公式使用处，从未建立登记习惯） | `ai-objective.ts:37,75-128`；`local-ai.ts:160,997,1103-1105,1003-1007`；`ai-policy.ts:185-231`；`ai-config.ts:37-98` 无对应条目；`ai-variant.ts:14-16` 只允许两个阈值名 | 至少把 `OBJECTIVE_TARGET_BONUS` / `KILL_WINDOW_BOOST` / 目标优先级登记，并加「斩杀价 > 任意铺牌价」的关系断言 | 01-D09、02-D05（前序标「高」，本文降为低：不影响单局结果） |
| L2 | `targetScore` 无任何断言（成因：断言只覆盖战略层入口，出牌层目标分没有独立用例） | `_checks-ai.ts:57` 的 import 列表没有 `targetScore`；而 `enemyRankScore` 有 5 条（`:322-333`） | 补「同条件下主帅 > 边锋」「饱和点不早于 X」两条 | 02-D04 |
| L3 | `pickStep` 是死参数（成因：轮次折扣从未实现，参数先加了占位） | 仅声明于 `position-score.ts:34`；调用方 `ai-draft.ts:81,259`、`_position-check.ts:117` 仍在传 | 接上末抓折扣或删参数 | 01-D02 |
| L4 | 4 张主帅/前锋适配表 + `scoreGeneralForRole` 无人调用（成因：适配表是早期抓将方案，被 positionScore 取代后未删） | `ai-draft.ts:132-150` 定义，`local-ai.ts:62` 仅导入；`COMMANDER_FIT` 只覆盖部分武将 | 删或接上；否则维护者改表零效果 | 01-D01 |
| L5 | `ai-skill.ts` 规则层是死代码且与内联报价不一致（成因：规则层先设计后弃用，内联报价另行演进） | `decideSkill`（`:193`）只被检查调用；`SKILL_RULES` 的强袭要求「`hp≤2` 且非斩杀窗口不发动」（`:172-174`），内联报价只要求 `hp>1` 且无武器仍报 42（`local-ai.ts:1612-1623`） | 二选一：接线或删除；保留就必须统一判据 | 03-D07 |
| L6 | 死计算 `damagePotential` / `deckInfo` / `PositionScore.faction`（成因：注释保留了「供复盘/贴延时」的意图，消费点后来被删） | `local-ai.ts:1042`（无读取）、`:1091`（`deck` 无读取）、`position-score.ts:321`（恒 0） | 删除；`damagePotential` 每回合白跑一遍 `lethalLine` | 01-D10、02-D13 |
| L7 | 计划与最终排序口径不同（成因：计划线与排序线在不同阶段实现，未共用分数） | `choosePlan` 用 `a.score`（`ai-policy.ts:374-383`），排序用 `turnValueOf + PLAN_BONUS`（`local-ai.ts:3191-3197`）→ `PlayTrace.plan` 与 `chosen` 可能不属于同一条线 | 用同一分数排序，或在 trace 里分别记「计划线分数」与「执行线」 | 02-D14 |
| L8 | AOE「直接赢下整局」判定不跳藤甲（成因：wins 按「有没有响应牌」写，未复用 predictAoe 的免疫集合） | `local-ai.ts:2381-2384` 的 `wins` 只看「是否有闪/杀」，`predictAoe`（`ai-forecast.ts:156`）会跳过藤甲 → 对挂藤甲且「阵亡即结束」的敌人 `wins=true` 会绕过净收益门槛 | `wins` 复用 `predictAoe` 的可命中集合 | 02-D16 |
| L9 | 斩杀键表两处维护 + 中文子串判定（成因：统计侧与出牌侧各自维护键表，归因靠中文文案） | `local-ai.ts:151-157`（21 键）与 `_mistakes.ts:40-49`（同 21 键，本次逐项核对一致）；`_mistakes.ts:134` 用 `reason.includes('斩杀')`，而 reason 文案由 `ai-objective.ts:79`（斩杀）与 `:132`（兜底「集火敌方核心」）生成 | 单一来源导出 + 用 `kind`/结构化字段判 missed-kill，不用中文 | 02-D11 |
| L10 | `PASS_SCORE` 三处独立读取，其中两处拿不到补丁值（成因：补丁门槛在决策入口算，旁路调用点仍读模块常量） | `ai-variant.ts:267`（fallback）、`ai-audit.ts:425`（「空过」标记）、`scripts/audit/screen.mjs:9`（`passCut`）；真实值在 `local-ai.ts:3180` | 统一从一次决策的 `passScore` 传入；`screen.mjs` 至少加同步注释或从共享常量生成 | 02-D10（本文新增 `ai-audit.ts:425`） |
| L11 | 死导入块（成因：文件拆分时整段 import 被复制） | `ai-draft.ts:36-58`、`ai-keep-context.ts:37-60` 从 `local-ai` 整体拷贝的 import，其中多数未使用；`tsconfig` 未开 `noUnusedLocals` | 清理，或开 `noUnusedLocals` 前先清 | 02-§5 |
| L12 | `general-archetypes.ts` 与 AI 零连接（成因：多值标签先服务定位台账，未设计进 AI 公式） | `grep from './general-archetypes'` 只命中两个 check 文件；副标签注释明确「不参与对局结算」 | 若要用于 AI，先定义「哪些标签进哪个公式」；否则文档里别把它写成 AI 的定位来源 | 01-D04 |
| L13 | 检查体系对链路的结构性缺口（成因：断言只锁方向性结论，评分组成没有用例） | 无 `SKILL_SCORE` 覆盖率断言；无 `targetScore` 断言；无「模式 `draftScore` 必须传 ctx」断言；无「技能确认率/放弃率」断言；无「部署必须考虑 base」断言 | 按 §13 的顺序补最小断言 | 01-D11、02-D04、03-§7 |
| L14 | 放弃决策不可统计（成因：放弃走「无候选」短路，没进候选记录） | `local-ai.ts:652-659` 的 `{noCandidates:true}` 没有候选分，`_mistakes.ts` 也没有「该发动却放弃」类 | 给「放弃」也记一条候选记录（分=0，原因=未命中分支） | 03-D01（症状） |
| L15 | 模式/输出文案与实现漂移（成因：文档与代码分别演进，缺同步校验） | `docs/design/position-scoring.md:206` 的 `DeployScore` 公式、`01` 里「无 GENERAL_ROLES 缺口断言」的说法、`03` 里「斩杀窗口覆盖 20 个 key」（实为 21） | 见 §11；文档与代码同时改 | — |

---

## 10. 与既有检查失败的关系

### 10.1 三组失败逐条定位（本次实跑）

| 失败 | 命令 | 失败项 | 与本文链路的关系 |
| --- | --- | --- | --- |
| 2 项 | `node scripts/run-engine-checks.mjs checks/engine/_variant-check.ts` | `归一到无定义的基 id 的技能已登记为独有`（`lushu_jing_tamo/_dingzhou/_zhimeng`）；`ALL_SKILL_IDS 中不存在未登记的幽灵 id`（`lushu_tamo/_dingzhou/_zhimeng`） | **命名契约层，不改变当下决策**：引擎与 AI 都按全 id 字面量匹配（`ai-respond-branches.ts:364,1600`、`ai-skill-option.ts:407`），所以 AI 分支今天仍能命中。但 `skillBaseId` 归一化会得到不存在的 `lushu_*` 基 id，任何「按基 id 分派」的改造（含本次 H2 的批量补分支）都会静默失配。见 §10.3 |
| 1 项 | `node scripts/run-engine-checks.mjs checks/engine/_checks-skills-1.ts` | `有闪且非留闪却硬吃致死伤害 → dodge-decline-lethal` | **失误统计口径漂移**：用例传 `currentDamage: 1, hp: 1`（`_checks-skills-1.ts:112-115`），而 `_mistakes.ts:105` 已收紧为 `currentDamage >= 2`（注释说明 1 点伤害属边缘合法深算）。这是「规则收紧后断言未同步」，与 AI 出闪决策无因果。见 §10.3 |
| 3 项（历史） | `_checks-ai.ts`「抓将分数相关」 | 当前**实测全绿** | 报告 `docs/武将定位校验/武将定位校验报告.md:1097` 记录的是历史状态；`CHANGELOG.md 的问题修复台账` 记录了处理方式：`GENERAL_TIER_SCORE` 整表删除 + `[选将]` 段 4 条断言换等价数据（抢搭档改「黄月英/文聘」等），**断言口径不变**。这正是 L13 的例证：断言只锁方向性结论，不锁评分组成 |

### 10.2 失败与「本文缺陷」的映射

| 本文缺陷 | 是否会被上述失败拦住 | 原因 |
| --- | --- | --- |
| H1 御策回血 | 否 | 缺少「选项必须选对方向」类断言；`_pending-coverage-check` 只认引擎分支 |
| H2 102 询问缺分支 | 否 | 同上；`if (skillId === …)` 被视为处理器 |
| H3 纯收益选项判 0 | 否 | 无「`gain` 必须 > 0」断言 |
| H4 目标层 vs 出牌层分裂 | 否 | `_checks-ai.ts:297-301` 只测目标层 |
| H5 目标分饱和/三套量纲 | 否 | `targetScore` 无断言；`_checks-ai.ts:445` 只测战略层 |
| H6 定位口径 | 部分 | `定位表缺口不扩大 ≤132` 只封增量；`compositionBonus` 的「两辅助算两输出」无断言 |
| H7 布阵不计 base | 否 | 只断言「辅助坐主帅」 |
| H8 只取第一张杀 | 否 | 无混合杀 + 仁王盾用例 |
| M15 非法 decline | 否 | 无「响应 payload 必须是合法 action」断言 |

其余 M/L 项与这三组失败**没有直接因果**：`_variant-check` 只管技能 id 台账；`_checks-skills-1` 的失败项是失误分类；
`_checks-ai` 的抓将断言当前全绿。它们的共同问题不是「断言红了」，而是「断言压根没测到这里」（L13），
所以 M/L 项能长期与全绿共存——这也解释了为什么这些缺陷要靠读代码和探针才能发现。

### 10.3 两处失败对本文结论的意义

1. **`_variant-check` 的 2 项失败不是「AI 坏了」，而是「改名会同时打到 AI」**。`_legal-check.ts:263` 已把 `lushu_jing_*` 加入白名单，
   所以合法性与引擎行为都正常；风险在 `skillBaseId`（`generals.ts:4950-4983`）。本文的 H2 修复建议是「按 skillId 批量补分支」，
   如果在改名之前做，会得到一份对 `lusu_*` 正常、对 `lushu_*` 失效的分支表。**建议先修命名台账，再补分支**。
2. **`_checks-skills-1` 的 1 项失败说明「AI 侧规则收紧后，检查可能停在旧口径」**。这与 L13 同源：
   失误分类（`_mistakes.ts`）是 AI 决策的「反向口径」，它的阈值改动必须与断言同批提交，否则 `npm run check` 的红绿就不可信。

---

## 11. 三份前序文档的冲突与定论

| # | 冲突 | 双方说法 | 代码事实 | 定论 |
| --- | --- | --- | --- | --- |
| 1 | `KILL_OFFER_KEYS` 键数 | 02-§5「21 个键，与 `_mistakes` 一致」；03-§4.2「覆盖 20 个 key」 | `local-ai.ts:151-157` 逐项计数 = 21；`_mistakes.ts:40-49` = 21，集合完全相同 | **21**。03 的「20」是笔误 |
| 2 | `GENERAL_ROLES` 缺口是否有断言 | 01-D11「没有断言 `SKILL_SCORE`/`GENERAL_ROLES` 的覆盖率或缺口不扩大」，同段又说「现在只剩定位表/布阵表」 | `_checks-ai.ts` 的 `定位表缺口不扩大 ≤ 当前缺口`；`布阵表缺口 = 0` | **有缺口上限断言，没有覆盖率断言**。准确说法：`GENERAL_ROLES` 有缺口上限；`SKILL_SCORE` 完全没有 |
| 3 | 是否存在失败断言 | 03-§7「与已知失败断言无关：仓库内没有记录任何当前失败的断言」 | 02-§7 实测 `_variant-check` 2 项 FAIL；`_checks-skills-1` 1 项 FAIL（本次复跑一致）；`CHANGELOG.md 的问题修复台账` 与 `武将定位校验报告.md:1097` 均有记录 | **03 的结论只在它跑的两支成立**；全仓现状是「2 + 1」项红，措辞应收窄为「本文相关两支全绿」 |
| 4 | `base` 与 `position` 的极差 | 01 附录 A 的 16 人池量级 | 探针 A 在全池与 16 人池分别测得两套量级 | **不矛盾，作用域不同**。本文同时给出两个作用域，避免「base:position ≈ 7:1」被误读成绝对值 |
| 5 | 目标层改选是否生效 | 02-D01「杀/拆/顺/酒不生效」；01-§3.4 只描述「四个叠加点」 | `local-ai.ts:2520,2234,2242,2478` 写死 `strategy.focusIndex`；`:1099` 只有 +8 | **02 正确，01 描述不完整**（01 未指出钦定分支） |
| 6 | `enemyCarryIndex` 的消费者 | 02-D06「零消费者」；01-D10 同 | `ai-strategy.ts:139-151` 只写不读；`teamCommitment` 仅 `_checks-ai.ts` 读 | 一致：**死字段** |
| 7 | 技能报价是否「无配置表」 | 03-§0「分值全是硬编码字面量，没有一张配置表」；01-§2.7 只列了 `SKILL_SCORE` 等表 | `SKILL_SCORE` 只被 `ai-draft.ts:120` 用于抓将（03-§4.3 自己也说了） | 一致：**技能发动无配置表**，`SKILL_SCORE` 不是发动权重 |
| 8 | 身份局 | 01-§3.1 与 02-§2.8 都说「没有身份局」 | `shared/src/types/cards.ts:35-39` 只有三种 `GameMode` | 一致；`ai-taunt.ts:345` 的「地主/主帅身份」只是嘲讽向量文案 |

---

## 12. 复现方式（只读）

### 12.1 检查（本次已跑）

```bash
cd client
node scripts/run-engine-checks.mjs checks/engine/_checks-ai.ts        # 检查全部通过
node scripts/run-engine-checks.mjs checks/engine/_variant-check.ts    # 技能定义契约检查失败 2 项
node scripts/run-engine-checks.mjs checks/engine/_checks-skills-1.ts  # 检查失败 1 项
```

### 12.2 探针 A：规模与量纲（esbuild 打包到会话临时目录，不入库）

方法与 01 附录 A 相同（`esbuild` + `nodePaths: ['../node_modules']`，`absWorkingDir: client`），把 `getGeneralPool` 的参数换成任意池即可复用。输出字段：

```
池规模（所选池的实际大小）与全量 GENERALS
SKILL_SCORE: 池内技能命中数与命中率
全部技能未登记武将清单
池内缺 GENERAL_ROLES / 缺 POSITION_ROLE_BY_ID 的缺口数
base 极差；position×0.5 极差
首抓前五（随池变化）
compositionBonus(<输出位武将>, [<缺登记武将>,<缺登记武将>]) = 0
compositionBonus(<输出位武将>, [<有核心标签>,<有核心标签>]) = 非 0
decidePickYield 抽样：让先 / 先选次数（取样方式不同次数会不同）
base 前三（随池变化）
```

探针内容（全部只读调用导出函数）：`getGeneralPool('brawl')`、`GENERALS`、`draftScore`、`scoreGeneral`、`decidePickYield`、`coreScoreOf`、`compositionBonus`、`SKILL_SCORE`、`GENERAL_ROLES`、`POSITION_ROLE_BY_ID`。

### 12.3 探针 B：语义表与御策（本文新增，确定性）

```ts
import { scoreSkillOption, decideUnregisteredSkill } from 'client/src/engine/ai-skill'
scoreSkillOption({ action: 'discard', label: '弃置一张不同类别的牌' }, { hp: 4, maxHp: 4 })  // 0
scoreSkillOption({ action: 'heal', label: '令【满宠】回复1点体力' }, { hp: 4, maxHp: 4 })     // 10
decideUnregisteredSkill([/* 上面两项 */], { hp: 4, maxHp: 4 })
// → { fire: true, option: 'heal', score: 10, reason: '回复' }
scoreSkillOption({ action: 'gain', label: '获得其一张手牌' }, ctx)   // 0
scoreSkillOption({ action: 'confirm', label: '发动' }, ctx)         // 0
scoreSkillOption({ action: 'give_none', label: '不分配，置入弃牌堆' }, ctx) // -4
decideUnregisteredSkill([{action:'a',label:'弃置一张牌'},{action:'b',label:'将一张牌置于牌堆顶'}], ctx)
// → { fire: false, option: 'decline', ... }   # 询问里没有 decline 选项时，这个 action 非法
```

### 12.4 观察「目标层 vs 实际执行」

```bash
# 单次不超过 12 局；不要用 audit pipeline。
# bug profile 默认 --count=50，必须显式压到 ≤12，否则违反本报告的执行约束。
cd client && npm run selfplay:bug -- --count=8
```

比较 `PlayTrace.objective.kind` / `objective.targetIndex` 与 `chosen` 候选的 `key`，再对日志里的实际目标座位
（结构化字段 `meta.targetSeats`，见 `game-actions/damage.ts:1094-1099`）核对。
`limit-enemy-next` 与 `focus-core` 交替出现、而【杀】始终打同一座位，即 H4 的现场。

### 12.5 按图跑一遍（给新人的最小路径）

1. `local-ai.ts:3939 aiAct` → `:3945 aiDraft`：读懂选将的三个 phase 分支；
2. `ai-draft.ts:67 draftScore`：算一遍某个武将的六项（探针 A 的代码可直接复用）；
3. `local-ai.ts:948 analyzeStrategy` → `ai-strategy.ts:121-136`：看 `focusIndex` 怎么来；
4. `local-ai.ts:1070 detectObjective` → `ai-objective.ts:67-138`：看五档优先级；
5. `local-ai.ts:990 offer` → `ai-policy.ts:405 estimateAction`：看一个候选的 `immediate` 怎么拼；
6. `local-ai.ts:3156-3197`：门槛、计划、排序；
7. 响应侧从 `local-ai.ts:594 aiRespond` 进 `ai-respond-branches.ts:154`，再进 `ai-skill-option.ts:964`；
8. 手牌从 `ai-keep-context.ts:188 keepValue` 进 `ai-keep.ts:35 skillKeepDelta`。

想把某一步的候选摊开看，用只读脚本调用 `listPlayOptions(state, AI_PLAYER_ID)`（`local-ai.ts:3815`）：
它复用 `aiPlayOne` 的收集路径，返回每个候选的 `key / score / gain / risk / strategic / turnValue`。
注意 UI 侧的 `local-dispatch.ts:183` 只用它给**人类**玩家列出选项，不是 AI 的调试入口。

---

## 13. 建议修复顺序（本报告不实施）

**P0（负收益 / 规则误判，先修这三条）**

1. **H1 御策**：给 `manchong_yuce` 加选项分支（敌方拥有者 → `discard`）。改动最小、收益确定。
2. **H3 语义表**：补 `gain/confirm/swap/peek` 四类正分；补完立刻加断言「`gain` 选项分数 > 0」，并复查所有走 default 的技能是否被反转。
3. **H2 最小可用分支**：按 03 §5.2 的 81 个 id（64 条）逐个确认「有正收益就 confirm」，并从高频武将开始。
   前置：先修 `lushu_jing_*` 命名台账（§10.3-1），否则新分支会在改名时集体失配。

**P1（策略不佳，改前先补断言）**

4. **H4/H5 目标口径统一**：把【杀】/拆/顺/酒切到 `preferredTarget`；统一「目标价值」为单一函数并重定 `clamp`。
5. **H8 杀牌配对**：按牌重试；顺带把转化杀分支的 `!slash` 改成「无可用普通杀目标」。
6. **H6 定位口径**：`compositionBonus` 与核心识别切到 7 类或 8 类口径；`rolesOf` 缺省不再返回 `['core']`。
7. **H7 布阵**：决定「加不加 base」，并把 `docs/design/position-scoring.md:206` 与实现对齐。
8. **M1 `SKILL_SCORE`**：补高频技能 + 覆盖率断言（与定位表的缺口上限同思路）。

**P2（一致性 / 可维护性，可与上面并行）**

9. **L1 登记数值**：目标层优先级、`OBJECTIVE_TARGET_BONUS`、`KILL_WINDOW_BOOST` 进 `ai-config`，并加「斩杀价 > 任意铺牌价」关系断言。
10. **L10 门槛单一来源**：`fallback` / `isInteresting` / `screen.mjs` 全部接收同一次决策的 `passScore`。
11. **L4/L6/L11 死代码**：`scoreGeneralForRole` + 4 张表、`pickStep`、`damagePotential`、`deckInfo`、死导入块，删或接，二选一。
12. **L13 检查补口**：按 §10.2 的「否」列逐个补最小断言，优先级：御策方向 > 语义表 `gain` > 模式 `draftScore` 传 ctx > AI 分支存在性。

---

## 附录：符号 → 位置速查

| 符号 | 位置 | 备注 |
| --- | --- | --- |
| `aiAct` / `aiPlayOne` / `aiRespond` | `local-ai.ts:3939` / `:895` / `:594` | 三个总入口 |
| `offer` | `local-ai.ts:990-1013` | 候选唯一入口 |
| `KILL_OFFER_KEYS` / `KILL_WINDOW_BOOST` | `local-ai.ts:151-157` / `:160` | 21 键 / 120 |
| `terms` / `focusBias` | `local-ai.ts:1097-1099` / `:1105` | +8 / +12 |
| `PASS_SCORE` / `NEGATE_THRESHOLD` / `PLAN_BONUS` / `TARGET_SCALE` | `ai-policy.ts:18/20/22/24` | 仅前两者可被补丁改 |
| `targetScore` / `enemyRankScore` / `reachableFocus` | `ai-policy.ts:185/220/237` | 三个目标分 |
| `detectObjective` / `objectiveFocusIndex` / `OBJECTIVE_TARGET_BONUS` | `ai-objective.ts:67/44/37` | 目标层 |
| `analyzeStrategy` / `enemyPlans` / `threatLevel` | `ai-strategy.ts:43` / `ai-memory.ts:546` / `ai-taunt.ts:371` | 战略与威胁 |
| `draftScore` / `scoreGeneral` / `decidePickYield` / `rankDeployments` | `ai-draft.ts:67/116/171` / `position-score.ts:367` | 选将 |
| `pickSkillOption` / `decideUnregisteredSkill` / `scoreSkillOption` | `ai-skill-option.ts:74` / `ai-skill.ts:85/66` | 选项层 |
| `respondSkillActivateConfirm` / `respondChooseTarget` / `respondSkillPickCard` | `ai-respond-branches.ts:154/1280/2367` | 触发层 |
| `keepValue` / `contextualKeepValue` / `skillKeepDelta` | `ai-keep-context.ts:188/194` / `ai-keep.ts:35` | 手牌价值 |
| `aiDiscard` | `local-ai.ts:3860` | 弃牌 |
| `auditGeneralTables` / `validateAiConfig` | `general-tables.ts:32` / `ai-config.ts:101` | 表/配置审计 |
| `classifyMistake` | `checks/engine/_mistakes.ts:116` | 失误分类 |
