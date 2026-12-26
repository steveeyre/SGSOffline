# 02 集火目标与出牌顺序

> 口径（2026-12-05 核对）：本文的 `文件名:行号` 是 HEAD `1f268aa` 时期的快照，当前工作区已整体漂移（`aiPlayOne` 895→990、`aiAct` 3939→5042，其余差值 90–840 行不等）。**定位请按函数名 / 小节标题**，行号只作方向参考。文中引用的 `docs/武将定位校验/` 目录已不存在，等价材料见 `docs/design/position-scoring.md` 与 `docs/武将标签/generals-tags.xlsx`。

> 范围：梅理（规则 AI）在一次出牌阶段里「打谁」与「先出什么」的真实执行路径。
> 只读分析，未改动任何代码与数据；未执行 git 提交；未跑长时自对弈。
>
> 路径说明：任务书里假设的 `client/src/ai/**`、`client/src/config/**` 在本仓库**不存在**。
> 实际实现全部在 `client/src/engine/**`；「配置」不是独立目录，而是
> `client/src/engine/ai-config.ts` 的登记表 + 各模块里的具名常量。
> 下文一律使用真实路径。

## 0. 结论速览

1. 进「打谁」的只有三层：战略层 `analyzeStrategy` 选一个 `focusIndex` → 目标层 `detectObjective`
   按优先级改选一个座位 → 出牌层 `targetScore` 给候选动作加减分。
2. 战略层与出牌层共用 `enemyRankScore`（`ai-policy.ts:220-231`）；目标层的产物**只以 +8 分**
   （`OBJECTIVE_TARGET_BONUS`）进入出牌层，而 `slash` / 拆 / 顺 / 酒 的目标分支仍看战略层
   `focusIndex`（缺陷 D-01）。
3. 出牌顺序不是一张静态优先级表，而是「候选分 = 预设 + 收益 − 风险 + 战略」→ 过 `PASS_SCORE`
   门槛 → 按计划（burst/control/value/defense）选线 → 按回合总收益排序 → 可选宏动作 PIMC
   改写 → 逐个尝试执行。执行成功后整个 `aiPlayOne` 重新进入，用最新状态重新打分。
4. 真正的权重表（`targetScore`、`enemyRankScore`、`BASE_SCORE`、`EQUIP_BASE`、tempo、
   `KILL_WINDOW_BOOST`、`focusBias`）**没有登记进 `ai-config.ts`**，`validateAiConfig()` 管不到，
   改符号或差一个 0 只能靠自对弈发现（缺陷 D-05）。
5. `Tempo.hold`、`Tempo.aggressive`、`deckInfo()`、`teamCommitment`、`enemyCarryIndex`、
   `tauntScore()`、`identityValue()` 都是算了不用或算完丢弃的死信号（D-06/D-07/D-13）。

---

## 1. 执行路径总览

每次轮到 AI 出牌，引擎调用 `aiAct`（`local-ai.ts:3939`），出牌阶段的全部工作在一次
`aiPlayOne`（`local-ai.ts:895-3526`）里完成。顺序如下（行号为 `local-ai.ts`）：

| # | 步骤 | 位置 | 说明 |
| --- | --- | --- | --- |
| 1 | 取当前角色、过滤矫诏封印牌、算惴恐/拒战限制 | 896-912 | 之后所有候选都要过 `use()` 的合法性与引擎预校验（914-937） |
| 2 | 战略层：`analyzeStrategy(state, playerId)` | 948 | 产出 `focusIndex` / `pressure` / `enemyCarryIndex` / `enemySaving` / `teamCommitment` |
| 3 | 记忆层：`enemyPlans(state, playerId)` | 950 | 每人下一回合能打出的伤害与 `threat` |
| 4 | 敌方排序：`rankEnemies(state, playerId, strategy.focusIndex)` | 953 | 用 `enemyRankScore` + 集火 +10 |
| 5 | 手牌/装备/判定区猜牌预计算 `guessByIndex` | 961-967 | 只为 `knownRich` 排序用，避免决策内重复 `guessHand` |
| 6 | `offer` 闭包挂到 `options`；候选按层次依次报价 | 990-1013，以及 1117-3133 | 见第 4 节 |
| 7 | 斩杀窗口、节奏、对手攒牌、受威胁程度 | 1015-1068，1082-1114 | 影响候选分与门槛 |
| 8 | 目标层：`detectObjective(...)` | 1070-1077 | 只产出一个 `ObjectivePlan` |
| 9 | 落成出牌层目标：`objectiveFocusIndex` → `preferredTarget` | 1078-1081 | 目标层打自己人时返回 -1，退回战略层 |
| 10 | `terms()`：目标分统一入口 | 1097-1099 | `targetScore` + 目标层 +8 |
| 11 | 可达性：`reachableFocus(preferredTarget, inRangeFoes)` → `focusTarget` | 1104 | 够不着就退到可达名单首位 |
| 12 | 补丁层：`beginDecision` / `applyPatchToOptions` | 3141-3148 | 可 veto/guard/priority/fallback 改分 |
| 13 | 门槛：`PASS_SCORE` 动态化 → `viableActions` | 3156-3185 | 无候选过门槛就 `PASS` 结束阶段 |
| 14 | 计划：`choosePlan(viable)` | 3186 | 选一条线（burst 优先打平） |
| 15 | 排序：`turnValueOf(...) + PLAN_BONUS` | 3188-3197 | 回合总收益 |
| 16 | 强制规则 `forcedPlayRule` 提到最前 | 3198-3206 | 反事实干预，允许绕过门槛 |
| 17 | 搜索层（默认开启）：宏动作 PIMC | 3219-3422 | 需领先 `MACRO_MARGIN=8` 才改写顺序 |
| 18 | 备选搜索：`play_rollout` / `value_prior` | 3423-3491 | 默认关闭 |
| 19 | 顺序执行：`ranked` 逐个 `run()`，失败就试下一个 | 3492-3525 | 成功即返回，`aiAct` 再次进入本函数 |

`aiAct` 的循环与阶段分派见 `local-ai.ts:3939-4114`；出牌阶段之外（响应、弃牌、判定）不在本文范围。

---

## 2. 集火目标

### 2.1 战略层：谁当「本回合集火目标」

`analyzeStrategy`（`ai-strategy.ts:43-172`）只读公开信息：

| 输入 | 位置 | 用途 |
| --- | --- | --- |
| 存活敌人/队友（按 `faction` 划分） | 46-47 | 目标集合 |
| 最近 48 条「使用/受伤」结构化事件（回看上限 400 条） | 16-18，69-78 | 压力与集火接力 |
| `entry.meta`（引擎写入的座位线索），缺失时退回 `inferLogMeta` 按名字反查 | 71-77 | 同名武将歧义时直接丢弃该条（52-63） |

产出：

- `pressure[]`：我方每个座位被针对程度。受伤行 +2（89-95），敌方出手指向我方 +1（115-118）。
- `pressureIndex`：被针对最狠的我方座位；`local-ai.ts:1084-1088` 用它加 `tempo.defense`
  （主帅 +10，自己 +8）。
- `ourHits`：本回合我方已对每个敌方座位出手次数，只统计**同回合**（101-112，`sameRound` 判定见 86）。
- **`focusIndex`**：`enemyRankScore` 取最大（121-136）：

```ts
enemyRankScore(e.g, {
    threat: threatLevel(state, e.g),                 // 0..3
    backfire: e.g.hp <= 1 ? 0 : damageBackfire(e.g), // 卖血/反击期望惩罚
    hits: ourHits.get(e.index) ?? 0,                 // 本回合已投入
})
```

- `enemyCarryIndex`：`hp*3 + hand*2 + (rolesOf 含 core ? 8) + (主帅 ? 4)`（139-151）。
- `enemySaving`：敌方平均手牌 ≥2.5 且近期几乎不出手（`enemyPlays <= 1`，162-166）。

平手时按座位下标升序（130-136 的 `>` 严格比较 → 先到的下标保留）。

### 2.2 威胁度 `threatLevel`（0..3）

`ai-taunt.ts:371-374`：

```text
threat = round(clamp(1 + active * 0.018 - health * 0.008, 0, 3))
```

- `active`：`activeAbility`（280-308）= 预设 `active` + `min(35, preset.hand * max(0, 手牌-2))`
  − 乐 25 / 兵粮 15 / 翻面 35 − 限定技已用比例 20 + 觉醒（已觉醒 ≥+15，接近觉醒 +10）+ 存活队友连携
  `min(25, Σ synergyWeight × 1.2)`（250-257）。
- `health`：`healthState`（318-342）= 体力比（主帅 60 / 其他人 45）× hp/maxHp + `min(25, 牌数×3.5)`
  + 防具（八卦 18 / 仁王 15 / 藤甲 14 / 其他 12）+ 坐骑 +6/+3 + 距离 `min(20, (最近距离-1)×7)`
  + 全员够不着 +15。
- 预设表 `GENERAL_TAUNT`（53-237，183 条）+ `FALLBACK_PRESET = { active: 60, passive: 0, hand: 3 }`（239）。

`passive`（311-315）只在 `tauntScore` 与 `damageBackfire` 的独立口径里用，
`threatLevel` **不读 passive**。

### 2.3 敌方排序分 `enemyRankScore`（权重表，硬编码）

`ai-policy.ts:220-231`：

| 项 | 权重 | 代码 |
| --- | --- | --- |
| 主帅 | +40（一次性） | 221 |
| 威胁度 | 12 × threat（0..3，即 0/12/24/36） | 222 |
| 已失血 | 6 × (maxHp − hp) | 223 |
| 一击必杀窗口 | hp ≤ 1 → +35 | 225 |
| 手牌少 | 4 × max(0, 3 − 手牌) | 226 |
| 本回合已投入 | 4 × hits | 227 |
| 卖血/反击 | − backfire（`damageBackfire` 见 `ai-synergy.ts:79-89`：遗计 10、奸雄 8、反馈 8、刚烈 10、魂姿 4） | 228 |
| 集火加权 | +10（仅 `rankEnemies` 传入） | 229 |

调用点与差异：

| 调用点 | 传入项 | 备注 |
| --- | --- | --- |
| `ai-strategy.ts:123-127` | threat, backfire, hits | 决定 `focusIndex` |
| `ai-respond-helpers.ts:176-185`（`rankEnemies`） | threat, focus | `local-ai.ts:953` 用，带 +10 |
| `ai-respond-helpers.ts:134-136`（`enemyTargetScore`） | 仅 threat | 不带 backfire、不带集火 |
| `ai-respond-helpers.ts:142-173`（`slashTargetValue`） | threat + 空手 +35、斩杀 +50/+70、八卦 −5、（可选）`damageSeverity−14`、`−damageBackfire`、铁索传导 | 出【杀】的目标价值 |
| `ai-skill.ts:114-131`（`rankSkillTargets`） | 可选 threat | 未注册技能的通用目标排序 |

### 2.4 目标层 `detectObjective`（优先级表）

`ai-objective.ts:67-138`，一次只返回一个最高优先级目标：

| 优先级 | kind | 条件 | 推荐序列 | 座位语义 |
| --- | --- | --- | --- | --- |
| 120 / 100 | `focus-core` | 敌方主帅可斩杀 / 集火目标 hp ≤ 2 且存在斩杀窗口（72-81） | wine → slash → lihuo/longdan/wusheng → duel/fire_attack → AOE | 打敌人 |
| 105 / 95 | `break-ally-delayed` | 队友判定区有乐/兵粮/闪电（84-93；主帅 105） | dismantle_ally → steal_ally | 打自己人 |
| 85 | `limit-enemy-next` | 敌方某人本回合还没动、`threat > 0`、且自己没被延时（96-109） | overindulgence → supply_shortage → dismantle → steal → borrow_sword | 打敌人 |
| 75 | `protect-ally` | 队友 hp ≤ 1，或 hp ≤ 2 且手牌 ≤ 2（112-122） | peach_garden → harvest → equip_armor/plus_horse → steal_ally | 打自己人 |
| 55 | `focus-core` | 兜底：有集火目标就压他（125-134） | 同斩杀序列 | 打敌人 |

落地规则（`ai-objective.ts:44-51`）：`protect-ally` / `break-ally-delayed` 返回 -1，
座位不在敌方名单也返回 -1；调用方据此退回 `strategy.focusIndex`（`local-ai.ts:1080-1081`）。

目标层对候选的实际影响只有两处：

1. `offer()` 里的序列加成（`local-ai.ts:995-998`）：
   `round(priority × 0.25 × max(0.4, 1 − 0.1 × 序列位置))`，最高 120×0.25 = 30 分，末位约 12 分。
2. `terms()` 里的 `OBJECTIVE_TARGET_BONUS = 8`（`ai-objective.ts:37`，`local-ai.ts:1099`）。

### 2.5 出牌层目标分 `targetScore`（权重表，硬编码）

`ai-policy.ts:185-199`：

```text
raw = 100 × 主帅
    + 30 × (非主帅 ? edgeGain : 0)          // edgeGain: 敌方人数 > 我方 ? 1 : 0（local-ai.ts:1095）
    + 20 × threat                          // 0..3 → 0..60
    + 12 × max(0, 3 − hp)
    + 10 × max(0, 4 − 手牌)
    + 10 × 铁索横置
    + 15 × armorMatch
    + 25 × killChance
    − 20 × defense
    − 30 × (ally ? allyRisk : 0)
score = clamp(raw × 0.15, −10, 28)          // TARGET_SCALE = 0.15（24 行），钳制在 198 行
```

缩放后各项的实际量级（乘 0.15）：

| 项 | 原始 | 折算 |
| --- | --- | --- |
| 主帅 | 100 | 15 |
| 威胁 3 | 60 | 9 |
| 每点失血（至多 3 点） | 12/点 | 1.8/点 |
| 手牌见底（0 张） | 40 | 6 |
| 斩杀概率 1.0 | 25 | 3.75 |
| 目标还能防（defense=1） | −20 | −3 |
| 人数差 | 30 | 4.5 |

调用点全部集中在 `local-ai.ts`：拆（2272）、顺（2297）、决斗（2355）、火攻（2451）、
杀（2576）、转化杀（2588/2604/2619/2638）、乐（2697）、兵粮（2718），以及多个技能的
`terms(...)`（如 1355、1366、1491、1508）。

### 2.6 可达性与回退

`reachableFocus`（`ai-policy.ts:237-240`）：

```ts
if (preferred >= 0 && inRange.includes(preferred)) return preferred
return inRange[0] ?? -1
```

- 首选够不着 → 退到「可达名单首位」；名单为空 → -1（不加集火权重）。
- `inRangeFoes` 的口径（`local-ai.ts:1025-1028`）：敌人、未被空城挡、不是陷阵落败目标、
  `getAttackRange(...).inRange` 为真，顺序沿用 `enemies` 的排序。
- `focusBias(index) = index === focusTarget ? 12 : 0`（1105），只用在【杀】排序（2523-2524）
  与部分技能（2130、2151）。

### 2.7 队友侧辅助目标

| 场景 | 选择函数 | 公式/口径 |
| --- | --- | --- |
| 给牌（仁德/明鉴/遗计/安恤…） | `bestGiftTargetByNeed`（`ai-synergy.ts:150-161`，默认开启 `gift_need_model`） | `cardNeedScore` + 配合权重 + 空手 +4 − 手牌 ×0.5；< −50 视为无人可给 |
| 给牌需求分 | `cardNeedScore`（108-147） | 主帅 12 + 缺牌 6/张 + 失血 4/点 + `cardFit×3` + 桃酒 20/10 + 闪 10/8 + 装备缺位 10/已装备 −6 + 连弩 12 + 花色 `suitAffinity/2` |
| 空城队友 | 112 | 手牌 0 直接 −80（宁可不给） |
| 解队友延时 | `local-ai.ts:2250-2256`（拆）、2303-2310（顺） | 固定 `BASE_SCORE + 30` |
| 青囊救谁 | `pickQingnangPlan`（`general-playbook.ts`）→ `local-ai.ts:1245-1253` | 友方 30 + 主帅 16 + 每点失血 4 + `tempo.defense` |
| 南蛮/万箭方向 | `pickDirection`（`ai-mcts.ts`） | 由 `teamView`/座位决定，`local-ai.ts:1179/1185/2398/2408` |
| 桃园/五谷 | 1172-1186 | 只比「我方失血总量 vs 敌方失血总量」，五谷还要求我方人数 ≥ 敌方 |

### 2.8 身份与信息边界（需求澄清）

本项目**没有身份局**：`GameMode` 只有 `classic` / `doudizhu` / `huanle_shuang`
（`shared/src/types/cards.ts:35-39`），阵营在选将/布阵阶段就固定，双方阵营全程公开。
因此「未知身份」这一层不存在，代码也用不着推断敌我：

- 敌我判定只有 `g.faction !== ownFaction`（`local-ai.ts:166-169`、`ai-strategy.ts:46-47`）。
- 主帅/边锋是公开的 `SeatRole`（`ai-taunt.ts:345-347`、`enemyRankScore` 221）。
- 真正「未知」的是手牌与牌堆：`guessHand`（`ai-memory.ts:275-345`）在
  `knownHand`（50-61）之外按剩余牌池做超几何估计；`handDodgeChance`（348-350）给出「闪得开」概率。
- 斗地主的地主阵营同样用 `faction` 表示，`identityValue` 注释里写的「地主」并不单独计价（见 D-07）。

如果将来加入身份局，需要新增的是「按行为推断身份」这一层；现有的 `pressure` / `ourHits`
只按固定阵营统计，不能直接复用。

---

## 3. 出牌顺序

### 3.1 候选是怎么排的（不是静态表）

`local-ai.ts:977-1013` 定义候选结构，`offer()` 是所有候选的唯一入口：

```ts
score = value ? value.immediate + boost : preset + 0 − 0 + (score − preset + boost)
boost = 目标层序列加成（0..30）
      + 斩杀窗口 KILL_WINDOW_BOOST(120)（命中 KILL_OFFER_KEYS 时）
      − 斩杀窗口装备惩罚(−120)（key 以 equip_ 开头时）
```

`KILL_OFFER_KEYS` 见 `local-ai.ts:151-161`；`KILL_WINDOW_BOOST = 120` 见 160。

窗口判定：

| 窗口 | 位置 | 判据 |
| --- | --- | --- |
| 斩杀窗口 `killWindow` | 1035-1040 | `lethalLine(...).lethal` 对任一敌人成立（`lethal.ts:35-80`，含杀/酒/决斗/AOE/火攻/技能直伤） |
| 主帅斩杀 `commanderKill` | 1067-1068 | 敌方主帅 `lethalLine.lethal` |
| 受威胁 `underThreat` | 1065-1066 | 我方主帅 hp ≤ 2，或有人 hp ≤ 1，或人数落后 |
| 对手攒牌 `enemySaving` | 1090 | `tempo.hold += 8`（但 `hold` 从未被读取，见 D-08） |

### 3.2 报价顺序（代码顺序）与实际排序

代码按「保命 → 过牌 → 技能 → 装备 → 拆顺 → 输出锦囊 → 酒 → 杀 → 借刀 → 延时 → 其余技能」
依次 `offer`（`local-ai.ts`：1117-3133），但报价顺序**不影响结果**——最终按分数排序。
预设分 `BASE_SCORE`（`ai-policy.ts:27-47`）给出的静态层次是：

```text
无中生有 90 > 铁索重铸 78 > 乐 70 / +1 马 70 > 顺手 65 / 兵粮 65
> 拆桥 60 = 技能兜底 60 > 决斗 55 > 杀 50 / 火攻 50 > 铁索(已备) 50
> 南蛮 45 / 万箭 45 > 五谷 40 / 借刀 40 > 桃园 30 > 酒 15 > 桃 10
```

装备另用 `EQUIP_BASE`（`ai-policy.ts:50-68`）+ `equipmentScore` 动态项（281-319）。
`presetPriority`（413-430）只对「键」做映射：`skill:*` → 60，`jiaozhao:*` → 内层牌名分，
`equip_*` → 30。

### 3.3 动作分 `estimateAction`

`ai-policy.ts:405-407`：

```text
immediate = preset + gain − risk + strategic
```

| 项 | 主要来源（示例） |
| --- | --- |
| gain | 杀 `round((期望伤害−0.5)×8) + 铁索传导 + 空手 10`（`local-ai.ts:2571-2573`）；决斗 `期望伤害×6 − backfire`（2352）；火攻 `命中×(24+传导) − backfire`（2448）；拆 `+1马 10 / 防具 6 / 判定区 8 / 缺牌 ≤4`（2240-2247）；顺 `min(14, 4 + 平均牌值)`（2291-2294）；AOE `净掉血×14`（2389） |
| risk | 藤甲 32 / 铁索前置 14 / 酒前置 22（2574）；拆顺打集火目标 10（2269/2295）；对手攒牌时决斗 8（2353）；AOE 无懈风险 `negateRisk×6`（2374/2390） |
| strategic | `tempo.output`（杀/决斗/火攻）、`tempo.burst`（铁索/酒）、`tempo.control`（延时）、`terms()` 目标分、`killBonus`、`disruptBonus`、`focusBias` |

`holdPenalty`（`ai-policy.ts:252-261`）只对转化杀生效：桃 ≤1 且不危险 20、闪 ≤1 → 12（否则 4）、
无懈 20、酒 8（`local-ai.ts:2591/2607/2622/2641`）。

### 3.4 门槛 `PASS_SCORE` 的动态化

`local-ai.ts:3156-3185`：

```text
handOverflow = max(0, 手牌 − 手牌上限)
basePass = handOverflow > 0
    ? max(0, 20 − handOverflow × 6)            // 溢出越多门槛越低，最低 0
    : 20 + slackBias − kongchengPressure       // 20 为 PASS_SCORE（ai-policy.ts:18）
slackBias = min(3, 手牌余量) × 1.5（实验 hand_pressure_slack，默认关）
kongchengPressure = 空城且手牌 1–2 时 手牌数 × 4（keep_skill_model，默认开）
passScore = thresholdFor(dc, 'PASS_SCORE', basePass)   // 补丁可覆盖（ai-variant.ts:405-413）
```

`viableActions` 用 `score >= threshold`（`ai-policy.ts:460-462`），`viable` 为空就
`endDecision(..., 'PASS', ...)` 并结束阶段（3182-3185）。

### 3.5 计划线 `choosePlan`

`ai-policy.ts:369-386`：

```text
对每条线取该线分数最高的前三名：total = s0 + 0.85 s1 + 0.7 s2
计划顺序 burst → control → value → defense，total 严格大于才换线（平手给靠前的线）
```

计划加成 `PLAN_BONUS = 4`（22 行）只在排序时给「属于该线」的候选加 4 分（`local-ai.ts:3195`）。

### 3.6 回合总收益 `turnValueOf`

`ai-policy.ts:439-457`：

```text
same  = 同线且 immediate 更低的同伴，降序取前三个：0.85 / 0.7 / 0.55
cross = 不同线同伴的最高分：0.5
final = immediate + 0.35 × (上述四项之和)
```

「更低的同伴才算后续」是为了避免两个候选互相抬分（443-447 的注释，断言见
`_checks-ai.ts:576-581`）。

### 3.7 补丁层与强制规则

- `applyPatchToOptions`（`ai-variant.ts:230-297`）：`veto`/`guard` 淘汰，`priority` 改分，
  `fallback` 在「全员低于门槛」时提分。
- `forcedPlayRule`（300-302）：反事实干预命中时把指定规则提到最前，并允许绕过门槛
  （`local-ai.ts:3198-3206`，执行时再看 `run()` 是否真成功，3495-3496）。
- 阈值计数只在结论真的翻转时登记（`ai-variant.ts:423-426`，调用点 `local-ai.ts:3207-3211`）。

### 3.8 搜索层（默认开启，只做微调）

| 层 | 开关 | 预算 | 改写条件 |
| --- | --- | --- | --- |
| 宏动作 PIMC | `macro_pimc`（默认 true，`local-ai.ts:3219`） | `MACRO_BUDGETS`（`ai-pimc.ts:137-158`）× `DECISION_NODE_CAP`（317-322：simple 1800 / complex 3840） | `best.score − second.score ≥ MACRO_MARGIN(8)`（`local-ai.ts:3378-3386`） |
| 宏线代表 | `macro_rep_topk`（默认 true） | 每线 2 个、落后本线 12 分内（`MACRO_REP_SPREAD`，`ai-pimc.ts:215`） | 斩杀窗口强制放行 4 条线（`local-ai.ts:3239-3244`） |
| 序贯停机 | `macro_sequential`（默认关） | 每 8 个世界检查一次，`MACRO_SEQUENTIAL_FLOOR=8`（284） | `sequentialStop === 'confident'` |
| 单步前瞻 | `play_rollout`（默认关） | 2 plies / 6 样本 / 并列窗口 6 / 最多 3 候选（`ai-mcts.ts:326-329`） | 中位数改写排序（3451-3456） |
| 价值先验 | `value_prior`（默认关） | 并列窗口 6，最多 3 候选，胜率差 ≥0.002（`ai-mcts.ts:331-333`） | 胜率差够大才换（3483-3488） |

推演分 → 规则分：`macroScore(prior, median) = prior + clamp(median/10, ±20)`
（`ai-pimc.ts:200-209`）。叶分量纲 `LEAF_SCALE = 400`（`ai-value.ts:183`）。

### 3.9 与集火目标的联动点

| 联动 | 位置 | 强度 |
| --- | --- | --- |
| 敌方排序 +10 | `ai-respond-helpers.ts:180`（传入）+ `ai-policy.ts:229`（权重） | 10 |
| `enemyTargetScore`/`slashTargetValue` 的威胁项 | `ai-respond-helpers.ts:135/146` | 12 × threat |
| 【杀】目标：先斩杀 → **战略层 focusIndex** → 价值排序 + `focusBias` | `local-ai.ts:2518-2524` | 直接钦定 |
| 拆/顺优先挑「集火对象且手牌 ≥2」 | 2234-2236，2262-2264，2286-2288 | 直接钦定 |
| 拆牌收益：+1 马对集火对象 10、其他人 6 | 2242 | 差 4 |
| 酒是否值得喝：集火对象且命中 ≥0.65 | 2478 | 布尔 |
| `terms()` 目标层 +8 | 1099 | 8 |
| 目标层序列加成 | 995-998 | ≤30 |
| 斩杀窗口 +120 | 1003 | 120 |
| 铁索连人按 `enemyTargetScore` 排序 | 1151 | 排序 |
| 延时锦囊目标按 `plan.threat` 排序 | 2684-2687，2705-2709 | 排序 |

### 3.10 蓄爆 / 过牌 / 停顿

- **过牌**：`draw_two` 门槛最高（90 分），只要 `spareDraws > 0` 就报价（1137-1141）；
  铁索无属性伤害时改重铸（1162-1169，78 + 有杀 +10）。
- **蓄爆**：没有独立的「蓄爆计划」。实际起作用的只有 `tempo.burst`（`ai-policy.ts:110-127`）
  给铁索/酒/连弩/武器加分，以及 `handOverflow` 把门槛压到 0 促使把牌打光。
  `Tempo.hold`（116、121）虽然被赋值、被 `enemySaving` 累加（`local-ai.ts:1090`），
  **没有任何读取点**，所以「留牌惩罚增量」从未生效。
- **停顿**：`viable` 为空 → PASS；或 `ranked[0].final < passScore` 直接跳出执行循环（3493）。
  门槛之外的「等一手」只能通过补丁的 guard/veto 表达。

### 3.11 目标非法 / 无目标时的回退

| 情况 | 回退 | 位置 |
| --- | --- | --- |
| 目标层选了自己人 | `objectiveFocusIndex` 返回 -1 → 用 `strategy.focusIndex` | `ai-objective.ts:44-51`，`local-ai.ts:1080-1081` |
| 首选够不着 | `reachableFocus` → 可达名单首位 | `ai-policy.ts:237-240`，`local-ai.ts:1104` |
| 可达名单为空 | `focusTarget = -1`，不加 `focusBias` | 同上 |
| 目标层无计划 | `objective = null`，无序列加成 | 1070-1077，995-998 |
| 空城/帷幕/智迟/免疫 | 候选层先过滤（`blockedByKongcheng`/`blockedByWeimu` 等） | `local-ai.ts:2259/2282/2323/2509` |
| 牌没有合法目标 | `offer` 不产生；`use()` 再校验一次 `cardUseInfo` | 917-936 |
| 引擎拒收 | `run()` 返回 false → 试下一个候选 | 3492-3522 |
| 全部候选被拒/低于门槛 | PASS，结束出牌阶段 | 3182-3185，3524 |
| 技能目标 | `rankSkillTargets` + `skillTarget`（首选 → 可达首位） | `ai-skill.ts:110-146` |

---

## 4. 配置项 vs 硬编码

### 4.1 已登记进 `ai-config.ts`（可被 `validateAiConfig` 拦住）

`ai-config.ts:37-98`：

| 名称 | 值 | 定义处 | 区间 |
| --- | --- | --- | --- |
| `policy.pass_score` | 20 | `ai-policy.ts:18` | 5–60 |
| `policy.negate_threshold` | 45 | `ai-policy.ts:20` | 10–90 |
| `policy.plan_bonus` | 4 | `ai-policy.ts:22` | 0–20 |
| `value.leaf_scale` | 400 | `ai-value.ts:183` | 100–2000 |
| `macro.unit` / `clamp` | 10 / 20 | `ai-pimc.ts:200/203` | — |
| `macro.margin` / `rep_spread` / `sequential_floor` | 8 / 12 / 8 | `ai-pimc.ts:212/215/284` | — |
| `search.expectimax_branches` | 2 | `ai-pimc.ts:339` | 1–8 |
| `search.node_cap.simple/complex` | 1800 / 3840 | `ai-pimc.ts:317-322` | — |
| `deck.size` | `DECK_SIZE` | `deck-meta.ts` | 104–208 |
| `tendency.*` | 见 `hand-tendency.ts` | 同上 | 0.5–2 |
| `value.weight.*` | 8 个权重 | `ai-value.ts:22` | −1..1 |

### 4.2 影响「打谁/先出什么」却完全没登记的硬编码

| 表/常量 | 位置 | 为什么不登记会出问题 |
| --- | --- | --- |
| `TARGET_SCALE = 0.15` | `ai-policy.ts:24` | 与 `clamp(-10, 28)` 共同决定饱和点；改 0.1 行为剧变 |
| `targetScore` 全部权重 | `ai-policy.ts:185-199` | 无断言、无区间校验，符号写反不会被发现 |
| `enemyRankScore` 全部权重 | `ai-policy.ts:220-231` | 同上；仅靠 5 条断言相对比较 |
| `BASE_SCORE` / `EQUIP_BASE` | `ai-policy.ts:27-68` | 预设分是整条顺序的骨架 |
| `matchTempo` 的 ±30/±20/±15/±10/±6 | `ai-policy.ts:110-133` | 直接改 burst/defense 权重 |
| `equipmentScore` 的 +50/30/20/15 | `ai-policy.ts:281-319` | 与 `EQUIP_BASE` 叠加 |
| `holdPenalty` 的 20/12/8/4 | `ai-policy.ts:252-261` | 影响转化杀是否值得 |
| `OBJECTIVE_TARGET_BONUS = 8` | `ai-objective.ts:37` | 目标层唯一进入出牌层的通路 |
| `detectObjective` 的优先级 120/105/95/85/75/55 | `ai-objective.ts:72-134` | 目标层的全部策略 |
| `KILL_WINDOW_BOOST = 120` | `local-ai.ts:160` | 斩杀窗口的唯一硬开关 |
| `focusBias = 12` | `local-ai.ts:1105` | 集火加权的第二份拷贝 |
| `threatLevel` 的 0.018/0.008/1 | `ai-taunt.ts:371-374` | 威胁度换算 |
| `GENERAL_TAUNT` 表 | `ai-taunt.ts:53-237` | 183 条手工数值 |

结论：**最该被 schema 守住的那几张表恰好都在登记表之外**（D-05）。

---

## 5. 训练 / 回归脚本里的拷贝

| 副本 | 位置 | 与源码的关系 | 风险 |
| --- | --- | --- | --- |
| `PASS_SCORE = 20` | `scripts/audit/screen.mjs:9` | 硬编码副本，用于 `passCut` 分类（60 行） | 源码门槛一改，复盘就把「门槛空过」归错类；仓库无同步校验（`grep` 无 check 引用该文件） |
| `KILL_KEYS` | `checks/engine/_mistakes.ts:40-51` | 与 `local-ai.ts:151-161` 的 `KILL_OFFER_KEYS` 逐项一致（本次核对：21 个键完全相同） | 两处需人工同步；新增伤害技能只改一处会让 missed-kill 统计失真 |
| `NON_LETHAL_SETUP_KEYS` | `_mistakes.ts:51` | 仅统计侧有 | 与出牌侧「解围键」概念重复 |
| `MACRO_CLAMP × MACRO_UNIT = LEAF_SCALE/2` | `ai-config.ts:50-51` 注释 + `_checks-ai.ts` 断言 + `ai-pimc.ts:196-203` 注释 | 三处文字描述同一约束，只有一处是真代码 | 改任一项要同时改另两处说明 |
| `upstream-ai-tables` | `scripts/audit/upstream-ai-tables.mjs` → `src/engine/ai-upstream-tables.ts` | 生成器 + 生成物；文件头注明「尚未接入决策逻辑」，形状由 `checks/engine/_checks-upstream-tables.ts` 校验 | 与本文链路无关，不要误以为在生效 |
| 死导入块 | `ai-draft.ts:36-58`、`ai-keep-context.ts:37-59` | 从 `local-ai` 整体拷贝的 import 列表，`targetScore`/`detectObjective`/`threatLevel` 等一个都没用 | `noUnusedLocals` 未开启（`client/tsconfig.json`），所以永远不会报错，容易误以为那里有第二套决策 |

---

## 6. 缺陷清单

> 每条都给「现象 → 证据 → 影响」。「严重度」按对胜负/可维护性的影响估计，不是引擎崩溃级。

### D-01 目标层选出的集火对象在【杀】/拆/顺/酒分支被忽略（高）

- 现象：`detectObjective` 可能把目标从战略层焦点改成「马上要动的威胁」（`limit-enemy-next`），
  但只有走 `terms()` 的候选吃得到这个改动。
- 证据：`local-ai.ts:1080-1081` 算出 `preferredTarget`；紧接着
  - 【杀】目标：`focusFoe = slashCandidates.find(index === strategy.focusIndex)`（2520），
    斩杀优先之后就直接钦定战略层焦点，`preferredTarget` 不参与；
  - `disruptFoe`（2234）、`dismantleGain` 的 +1 马加权（2242）、酒是否值得（2478）
    同样写死 `strategy.focusIndex`；
  - `preferredTarget` 只在 1099 的 `terms()` 里 +8。
- 影响：目标层「限制下回合威胁最高的人」这件事，在杀/拆/顺/酒上完全不生效，
  只在决斗、火攻、乐、兵粮、技能上生效 → 半生效配置，且无法从 `PlayTrace.objective`
  直接看出「说打 A、实际打 B」。

### D-02 同一概念三套权重、三套量纲（高）

- 「1 血目标更该打」在三个地方是三个数：
  - `targetScore`：`12 × (3 − hp)` 再 ×0.15 → **1.8/点**，且以 3 为基准（`ai-policy.ts:191`）
  - `enemyRankScore`：`6 × (maxHp − hp)`，另 hp ≤ 1 再 **+35**（223、225）
  - `slashTargetValue`：空手 **+35**，可斩杀 **+50（边锋）/ +70（主帅）**（`ai-respond-helpers.ts:147-151`）
- 影响：同一个目标在不同分支的排序可能相反；「低血优先」在出牌层几乎不可见，
  在排序层却压过主帅的 40 分底分（见 7.2 的断言 `残血目标优先于满血主帅`）。

### D-03 `targetScore` 饱和，目标间差异被钳平（高）

- 现象：`raw` 对主帅至少 100，加上 threat（≤60）、失血（≤36）、手牌（≤40）、斩杀（≤25）
  很容易越过 `28 / 0.15 ≈ 187`，于是被 `clamp` 到 28；任何两个「主帅/高威胁」目标同分。
- 证据：`ai-policy.ts:24`（0.15）、`ai-policy.ts:198`（`Math.max(-10, Math.min(28, ...))`）。
- 影响：同分后由 `|| a.index - b.index` 兜底（`local-ai.ts:2516/2524`、`2260`、`2284`），
  即「永远打座位靠前的人」；与「集火对象频繁切换」的观感不一致时，根因常在这里而不是
  `focusIndex` 抖动。

### D-04 `targetScore` 没有任何断言覆盖（高，可维护性）

- 证据：`_checks-ai.ts:57` 只导入 `enemyRankScore / estimateAction / presetPriority /
  reachableFocus / turnValueOf / viableActions`，**没有** `targetScore`；
  全仓 `grep targetScore` 只有定义（`ai-policy.ts:185`）、调用（`local-ai.ts` 多处）、
  以及 `ai-draft.ts`/`ai-keep-context.ts` 的死导入。
- 对照：`enemyRankScore` 有 5 条断言（`_checks-ai.ts:322-333`），其中
  `集火加权只差 10 分`（328-330）把 +10 钉死。
- 影响：改 `targetScore` 的权重、符号、缩放都不会被 `npm run check` 拦住；
  而改 `enemyRankScore` 的 focus 权重会立刻打红。

### D-05 最关键的权重表不在 `ai-config.ts` 登记范围（高）

- 证据：`ai-config.ts:37-98` 只登记 pass/negate/plan/leaf/macro/search/deck/tendency/value.weight；
  第 4.2 节列出的 13 组表全部没有登记。
- 影响：`validateAiConfig()` 的「区间 + 重名 + 有限数」保护对「打谁/先出什么」无效；
  少写一个 0、正负颠倒只能靠 20 局自对弈事后发现。

### D-06 `teamCommitment` / `enemyCarryIndex` 算了不用；武将定位标签对选敌无影响（中）

- 证据：`ai-strategy.ts:138-151` 计算 `enemyCarryIndex`（含 `rolesOf(...).includes('core') ? 8`），
  `168-171` 返回 `teamCommitment`；全仓 `grep` 只有 `_checks-ai.ts:514/524` 读 `teamCommitment`，
  `enemyCarryIndex` **零消费者**。
- 补充：`general-archetypes.ts:11-13` 明确「副标签只做台账口径，不参与对局结算」；
  `rolesOf` 的 `core` 只在这段死代码里出现。
- 影响：任务书里问的「武将类型/标签」实际只通过 `GENERAL_TAUNT` 手工 active/passive 表进入；
  「对手核心」这个概念在链路里不存在。

### D-07 `tauntScore` / `identityValue` 未接入决策（中）

- 证据：`ai-taunt.ts:363-365`（`tauntScore = active + passive×0.65 − health×0.45`）、
  `345-347`（主帅/地主 100）；`grep` 只在 `_checks-ai.ts:67` 与断言里出现。
- 影响：`passive`（卖血/难啃）在威胁度里完全不参与，只通过 `damageBackfire` 的另一套
  （10/8/4 的粗表）在 `enemyRankScore` 里扣分；两套「卖血将不值钱」的口径并存。

### D-08 `Tempo.hold` / `Tempo.aggressive` 是死字段（中）

- 证据：赋值在 `ai-policy.ts:111/116/121`、累加在 `local-ai.ts:1090`；
  全仓 `grep "tempo.hold"` / `".aggressive"` 只有赋值，**没有读取**。
- 影响：`enemySaving`（对手攒牌）、主帅低血（`tempo.hold += 30`）都不会真的抬高留牌意愿；
  `play-scoring.md` 里「蓄爆/留牌」相关的设计意图在代码里落空。

### D-09 补丁的 `fallback` 用未打补丁的 `PASS_SCORE`（中）

- 证据：`ai-variant.ts:266-267` `const lifted = bestScore < PASS_SCORE`；
  真实门槛在 `local-ai.ts:3180` 由 `thresholdFor(dc, 'PASS_SCORE', basePass)` 决定
  （`ai-variant.ts:405-413`）。
- 影响：补丁把门槛调到 30、`bestScore = 25` 时，`fallback` 判定 `25 > 20` 不触发；
  同时没有任何候选能过 30 → 整阶段空过，且 A/B 会把「补丁无效」误判成「规则无效」。
  另外 `handOverflow > 0` 时 `basePass` 可能低到 0，fallback 仍按 20 判断。

### D-10 `screen.mjs` 的 `PASS_SCORE` 副本不同步（中，影响复盘归因）

- 证据：`scripts/audit/screen.mjs:9`；用于 `passCut`（60 行）。
- 影响：源码 `PASS_SCORE` 一旦改动，离线筛选会把「门槛空过」和「规则缺失」混为一类，
  与 `local-ai.ts:3149-3155` 注释里强调的两类归因直接冲突。

### D-11 斩杀键表两处维护 + 中文子串判定（中）

- 证据：`local-ai.ts:151-161` 与 `_mistakes.ts:40-51`（本次核对 21 键一致）；
  `_mistakes.ts:134` 用 `objective.reason.includes('斩杀')` 判 missed-kill，
  而 `reason` 是 `ai-objective.ts:79` 生成的中文文案（兜底目标的 reason 是「集火敌方核心」，不含「斩杀」）。
- 影响：改文案（例如「核心目标已进入斩杀线」→「可收人头」）会让 missed-kill 静默归零；
  新增伤害键只改一处会让漏刀统计失真。

### D-12 只用第一张【杀】做「牌 × 目标」配对，缺少按牌重试（中）

- 证据：`local-ai.ts:2503` `const slash = slashesInHand[0]`；2509-2517 的过滤与
  2516 的 `slashTargetValue` 都用这张；转化杀分支全部以 `!slash` 为前提
  （2583 龙胆、2595 活墨、2612 武圣、2627 龙怒）。
- 场景：手牌 `[黑杀, 红杀]`，全部可达目标都挂仁王盾 → 第一张（黑杀）让
  `slashTargetValue` 直接 `-100`（`ai-respond-helpers.ts:145`），`slashCandidates` 为空
  → 整轮不出杀，也不会换红杀、更不会用龙胆/武圣/活墨去补（都要求 `!slash`）。
- 影响：牌序靠前的牌选错一张，整条【杀】线失效；属于「顺序依赖的隐性错误」。

### D-13 死计算：`damagePotential`、`deckInfo`（低，但每次决策都付成本）

- 证据：`local-ai.ts:1042` 计算 `damagePotential`（对每个敌人跑一遍 `lethalLine`），
  全函数无读取；`local-ai.ts:1091` `const deck = deckInfo(state, active)`，
  `deck.dodgeThin/slashThin` 全仓无消费者（`ai-policy.ts:145-164`）。
- 影响：每回合固定多做一轮斩杀评估；「牌堆闪/杀密度」这个信号从未影响任何候选，
  注释里「供复盘与贴延时前的判断使用」与实际不符。

### D-14 计划与最终排序口径不同（低）

- 证据：`choosePlan(viable)` 用 `a.score`（`ai-policy.ts:374-383`），
  排序用 `turnValueOf(...) + PLAN_BONUS`（`local-ai.ts:3191-3197`），执行取 `ranked[0]`（3492）。
- 影响：可能选出 `plan = burst`，但最终执行的是 `value` 线的高分候选；
  `PlayTrace.plan` 与 `chosen` 的语义因此不完全一致，复盘时容易误读。

### D-15 集火加权在「可达性」与「目标层」之间分裂（中）

- 证据：`preferredTarget`（1081）可能不在攻击范围；`focusTarget` 退到 `inRangeFoes[0]`（1104），
  而 `inRangeFoes` 的顺序来自 `enemies`（953，按战略层焦点 +10 排好）。
- 影响：一旦上马/上武器/铁索改变了攻击范围，下一张牌的 `focusTarget` 会跳变；
  同回合内「加权的人」与「目标层想打的人」可能一直不是同一个，表现为集火对象频繁切换。

### D-16 AOE 的「直接赢下整局」判定与 `predictAoe` 口径不一致（低）

- 证据：`local-ai.ts:2381-2384` 的 `wins` 对每个存活敌人判断「是否一定能响应」，
  但没有跳过藤甲；`predictAoe`（`ai-forecast.ts:163`）会跳过藤甲角色。
- 影响：对挂藤甲、且阵亡即结束对局的敌人，`wins = true` 会绕过「净收益 < 0 不开」的门槛
  （2385），而实际这一发对他无效。

### D-17 无身份局（需求澄清，不是缺陷）

- 证据：`GameMode` 只有三种（`shared/src/types/cards.ts:35-39`），敌我全程由 `faction` 判定。
- 结论：任务书里的「身份局中未知身份的敌人/队友如何处理」在本仓库不适用；
  若将来加身份局，需要新增身份推断层，现有 `pressure`/`ourHits` 不能直接复用（见 2.8）。

---

## 7. 与现有断言 / 已知失败的关系

### 7.1 本次实跑结果

| 命令 | 结果 |
| --- | --- |
| `node scripts/run-engine-checks.mjs checks/engine/_checks-ai.ts` | **全部通过**（含 `[目标层]`、`[战略]`、`[评分]`、`[数值配置]`、`[失误判定]` 各段） |
| `node scripts/run-engine-checks.mjs checks/engine/_variant-check.ts` | **2 项 FAIL**：`归一到无定义的基 id 的技能已登记为独有`、`ALL_SKILL_IDS 中不存在未登记的幽灵 id`，涉及 `lushu_tamo / lushu_dingzhou / lushu_zhimeng` |

第二组失败与本文链路无关（技能 id 台账），是当前工作树既有的问题，记录在此仅为说明
「`npm run check` 现在不是全绿」，不据此认定本文缺陷。

### 7.2 断言与本文结论的对应

| 断言 | 位置 | 与缺陷的关系 |
| --- | --- | --- |
| 主帅优先于同条件边锋 | `_checks-ai.ts:322-324` | 锁住 +40；改 `enemyRankScore` 主帅权重会打红 |
| 威胁度直接拉高排序 | 325-327 | 锁住 12 × threat 的正负 |
| 集火加权只差 10 分 | 328-330 | 把 +10 钉死；`focusBias = 12` 的**第二份**加权没有断言（D-01/D-15） |
| 卖血将的排序被压低 | 331-333 | 锁住 backfire 为负；但 `tauntScore` 的 passive 路径无断言（D-07） |
| 够得着/够不着/无首选 四条 | 336-339 | 锁住 `reachableFocus` 的三种回退 |
| 集火目标优先敌方主帅 | 435-436 | 与 D-02/D-03 直接相关：这条只测战略层，不测出牌层 |
| 残血目标优先于满血主帅 | 438-446 | 与 D-02 冲突的根源：这里要求 +35 压过 +40 |
| 目标层改选更该限制的敌人 | 297-301 | 只测「目标层选谁」与 `objectiveFocusIndex`，**不测**出牌层是否真的打他（D-01） |
| 动作评分 / 预设 / 回合收益 6 条 | 562-585 | 锁住 `estimateAction`、`presetPriority`、`turnValueOf` 的算术 |
| 数值配置 9 条 | `[数值配置]` 段 | 只覆盖登记表内的参数，对 4.2 的表无保护（D-05） |
| 斩杀线但无伤害候选不算漏刀 | `[失误判定]` 段 | 锁住 missed-kill 的候选前置条件，但没锁 `reason` 文案（D-11） |

### 7.3 代码注释里记录的已知失败（历史证据）

这些是缺陷成因的现场记录，说明当前写法是被具体 case 逼出来的补丁，而不是统一设计：

| 记录 | 位置 | 反映的问题 |
| --- | --- | --- |
| 斩杀窗口下 AI 选铺牌/拆顺错过斩杀（复盘 82% 错手是 missed-kill） | `local-ai.ts:999-1002` | 预设分与目标层加权量级不对等 → 用 +120 硬压（D-03 同类问题） |
| seed 1000 step 141：铁索 149 vs 杀 110，被 `spread=12` 筛掉 | 3227-3230 | 规则层排序把斩杀支路挤出搜索 |
| seed 6246：同一张杀被重复选近 3 万次，一局卡在第 84 大回合 | 1029-1033 | 「报价 → 引擎拒绝 → 再报价」的循环风险 |
| seed 3 step 160：对方只剩无懈、我方无杀，决斗必胜却不报价 | 2318-2321 | 候选门槛与斩杀线口径不一致 |
| seed 0 step 241 / seed 5 step 195：斩杀线宣称能杀却无候选 | `lethal.ts:56-58` | 斩杀线与候选生成口径不一致 |
| 目标层说能斩、实际无伤害候选（seed 3022 step 196） | `_mistakes.ts:129-133` | 同上，已用「必须有伤害候选」兜住统计 |
| 门槛改动报告 10 万次生效却零次翻转 | `ai-variant.ts:415-421` | 阈值计数口径（已修，但 D-09 仍是同类「读取点不一致」） |

---

## 8. 复现与核验方式（只读）

```bash
# 断言现状（本次已跑）
cd client
node scripts/run-engine-checks.mjs checks/engine/_checks-ai.ts
node scripts/run-engine-checks.mjs checks/engine/_variant-check.ts

# 若需要观察「目标层 vs 实际执行」的分裂（D-01）
# 用 selfplay:bug 抓 PlayTrace，比较 trace.objective.targetIndex 与 chosen 的目标座位；
# 单次不超过 12 局，不要用 audit pipeline。
```

关键代码入口（按阅读顺序）：

1. `client/src/engine/local-ai.ts:895-1104`（一次出牌的全流程与目标落点）
2. `client/src/engine/ai-strategy.ts:43-172`（战略层）
3. `client/src/engine/ai-objective.ts:67-138`（目标层）
4. `client/src/engine/ai-policy.ts:185-231`（两套目标分）
5. `client/src/engine/local-ai.ts:3134-3525`（门槛 / 计划 / 排序 / 搜索 / 执行）
