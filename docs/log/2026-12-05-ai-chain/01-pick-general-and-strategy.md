# 01 选将与战略目标：梅理 AI 链路前段

> 口径（2026-12-05 核对）：本文的 `文件名:行号` 是 HEAD `1f268aa` 时期的快照，当前工作区已整体漂移（`aiPlayOne` 895→990、`aiAct` 3939→5042，其余差值 90–840 行不等）。**定位请按函数名 / 小节标题**，行号只作方向参考。文中引用的 `docs/武将定位校验/` 目录已不存在，等价材料见 `docs/design/position-scoring.md` 与 `docs/武将标签/generals-tags.xlsx`。

> 只读分析，不改任何代码与数据。所有结论以**当时**工作区代码为准（HEAD `1f268aa` + 当时的未提交改动）；现状差异见上方口径头。
> 相关旧文档（`docs/design/position-scoring.md`、`docs/武将定位校验/`、报告 §12–§13）只作对照，不作为依据；本文每条判断都指向具体文件与行号。

## 0. 范围、验证方式与结论速览

本文覆盖 AI 在一局对局里**开局到「本回合往哪打」这一步**的全部决策：

1. 选将阶段的**让先判定**与**抓将打分**（`ai-draft.ts`）；
2. 选将结束后的**三人布阵**（`position-score.ts` 的枚举 + `ai-draft.ts` 的入口）；
3. 进入对局后每回合的**战略层**（`ai-strategy.ts`）与**目标层**（`ai-objective.ts`），以及它们落到出牌候选上的加权（`local-ai.ts` 的 `offer`）。

验证手段（本次实际执行，可复现）：

| 用途 | 命令 | 结果 |
| --- | --- | --- |
| AI 回归检查 | `cd client && node scripts/run-engine-checks.mjs checks/engine/_checks-ai.ts` | 全部通过（末行 `检查全部通过`） |
| 位置/抓将检查 | `cd client && node scripts/run-engine-checks.mjs checks/engine/_position-check.ts` | 全部通过（末行 `位置评分检查全部通过`） |
| 统计口径探针 | 见附录 A（esbuild 打包临时脚本，不入库） | 见各缺陷「证据」栏 |

> 全库检查里「抓将分数相关 3 项失败」是 `docs/武将定位校验/武将定位校验报告.md:1097` 记录的历史状态；当前这两组断言实测全绿，具体对应关系见 §5。

**结论速览**：

- 选将 = `base`（体力×10 + 技能权重）+ 四项局势修正 + 0.5×位置边际 + 0.4×抢人前瞻；**位置项量级只有 4.5 分，base 极差 32**，实际首抓由体力与技能条数主导（§2.3、D-03）。
- 让先只看「池内核心数」，`CORE_FLOOR=60` / `CORE_GAP=12` 与 `base` 不同尺度，实测 32 个 16 人池里 21 次判「让先」，其中出现过头名 95 分仍让先的情形（§2.2、附录 A）。
- 布阵只用位置分、**不叠加 base**，与 `docs/design/position-scoring.md:206` 的公式不符；实测 base 最高的武将进了替补（D-05）。
- 战略目标 = `analyzeStrategy`（集火/被针对/攒牌）→ `detectObjective`（120/105/85/75/55 五档）→ `offer` 加权（序列 + 目标座位 +8 + 集火 +12 + 斩杀 ±120）；其中只有 `PASS_SCORE`/`NEGATE_THRESHOLD` 可配置（§3、§3.6）。
- 该段共 11 条缺陷，核心是**三套武将定位口径并存**（AI 用的是覆盖率不足的 5 类旧表，缺口以 `auditGeneralTables()` 的实时输出为准；多值标签表完全没被 AI 引用）与**检查体系对选将口径零覆盖**（§4、D-04、D-11）。

## 1. 执行路径总图

```
匹配创建
 ├─ createLocalMatch(WARM/COOL)                 local-match.ts:29
 │   pickState.pool = 洗牌后取前 16 名          local-match.ts:55
 │   waitingForPickYield = true                 local-match.ts:60
 │
 ├─ [每步] aiAct(state, playerId)               local-ai.ts:3939
 │   └─ aiDraft(state, playerId)                local-ai.ts:3945 → ai-draft.ts:288
 │       ├─ GENERAL_PICK & waitingForPickYield  ai-draft.ts:195
 │       │    └─ 暖方：decidePickYield(pool)    ai-draft.ts:198 → 171
 │       │       └─ handlePickYield(...)        local-match.ts:89
 │       ├─ GENERAL_PICK & 轮到我               ai-draft.ts:204-247
 │       │    ├─ candidates = 池 − 已选          ai-draft.ts:207-209
 │       │    ├─ rivalNow = predictRivalPick    ai-draft.ts:216 → 101
 │       │    ├─ for 候选: draftScore(...).total ai-draft.ts:222 → 67
 │       │    │        + (rivalNow−rivalAfter)×0.4   ai-draft.ts:232-235
 │       │    ├─ setDraftTrace                 ai-draft.ts:242
 │       │    └─ localPickGeneral               local-match.ts:114
 │       └─ DEPLOY & 未部署                      ai-draft.ts:250-283
 │            └─ rankDeployments(picked, ctx, positionScore)  ai-draft.ts:263
 │
 └─ 对局中每回合（aiPlayOne）                   local-ai.ts:895
     ├─ analyzeStrategy → focusIndex/pressure   local-ai.ts:948 → ai-strategy.ts:43
     ├─ enemyPlans → threat/damage              local-ai.ts:950 → ai-memory.ts:546
     ├─ rankEnemies(focusIndex)                 local-ai.ts:953
     ├─ lethalLine → killWindow                 local-ai.ts:1035-1041
     ├─ detectObjective(...)                    local-ai.ts:1070 → ai-objective.ts:67
     ├─ preferredTarget / focusTarget           local-ai.ts:1080-1105
     ├─ matchTempo(+压力/攒牌修正)               local-ai.ts:1082-1114 → ai-policy.ts:102
     └─ offer() 里叠加：目标序列 / 斩杀 / 集火   local-ai.ts:990-1013, 1099
```

伪代码（选将 + 首回合目标）：

```text
on draft:
  if waitingForPickYield:
     if myFaction == WARM:  yield = decidePickYield(pool)        # 核心数 ≥2 则让先
     else: return（等暖方）
  if currentPickFaction != myFaction: return
  for g in candidates:
     s(g) = scoreGeneral(g)                       # 体力×10 + 技能权重/类型
          + synergyBonus(g, myPicked)             # 与己方已选配合，封顶 12
          + denialBonus(g, rivalPicked)           # 抢对手缺的那一半，≤10
          + compositionBonus(g, myPicked)         # 阵容缺口，±14 级别
          + counterBonus(g, rivalPicked)          # 对位克制 ×1.5，±3.75
          + 0.5 × (TeamValue(myPicked ∪ g) − TeamValue(myPicked))
     + 0.4 × (对手当前最佳 − 我拿走 g 后对手最佳)   # 仅对手已有人时启用
  pick argmax s(g)

on deploy:
  best = argmax over C(8,3)×6 of Σ positionScore(g, pos, worstMatchup)
  deploy(best.commander, best.flankA, best.flankB)

on each action phase:
  strategy  = analyzeStrategy(state)               # 集火目标 / 被针对 / 对手攒牌
  plans     = enemyPlans(state)                    # 对手下一回合威胁
  killWin   = ∃ 敌人在 lethalLine 内
  objective = detectObjective({focusIndex, allies, enemies, plans, killWin, commanderKill})
  target    = objectiveTarget ≥ 0 ? objectiveTarget : strategy.focusIndex
  target    = reachableFocus(target, inRange)
  tempo     = matchTempo(...) + 压力/攒牌修正
  every offered action: score += 目标序列加权 + (目标==target ? 8 : 0) + 斩杀窗口 ±120
```

## 2. 选将阶段

### 2.1 池、座位与选将序列（都是硬编码）

| 事实 | 位置 | 值 |
| --- | --- | --- |
| 池大小 | `local-match.ts:55` | 偏好池洗牌后 `slice(0, 16)` |
| 池版本 | `local-match.ts:48` + `generals.ts:5194-5204` | `classic2013` / `balance` / `balance_ext` / `brawl`（未知值抛错，不再静默回落） |
| 选将顺序 | `shared/src/types/state.ts:20-30` | `WARM, COOL,COOL, WARM,WARM, … , WARM`（16 抓，双方各 8） |
| 让先后序列 | `local-match.ts:78-81` | 整表冷暖对调 |
| 当前该谁抓 | `local-match.ts:106-111` | `PICK_SEQUENCE[pickStep]` |
| 一次抓将的落子 | `local-match.ts:114-132` | 校验轮次/未重复 → push → `pickStep++`；满 16 抓转 `DEPLOY` |
| 布阵座次 | `local-match.ts:154-162`、`247-259` | 冷 A(0)→冷主(1)→冷 B(2)→暖 B(3)→暖主(4)→暖 A(5)；主帅 +1 体力上限（`local-match.ts:169-174`） |
| 起手牌 | `local-match.ts:196-199` | 暖主 5 张，其余 4 张 |

注意：池 16 人、抓 16 次，**没有任何武将落选**。选将阶段的决策实质是「这 8 个人怎么分配」，而不是「谁会被剩下」。

### 2.2 让先判定（`decidePickYield`）

```text
coreScore(g) = scoreGeneral(g)
             + Σ_{other∈pool} 0.5 × clamp(synergyWeight(g,other), 0, 4)
             + 4 × |{other : synergyWeight(g,other) ≥ 5}|
rank = sort(coreScore desc, id asc)
top  = rank[0]
coreCount = |{g : coreScore(g) ≥ top − 12}|
if top < 60        → 先选（"池内没有明显核心"）
if coreCount ≥ 2   → 让先（"N 个核心，让先锁定两个"）
else               → 先选（"仅一个核心"）
```

- 代码：`ai-draft.ts:159-169`（`coreScoreOf`）、`171-188`（`decidePickYield`）。
- 常量：`CORE_PARTNER_WEIGHT = 5`、`CORE_PARTNER_BONUS = 4`、`CORE_GAP = 12`、`CORE_FLOOR = 60`，全部写死在 `ai-respond-helpers.ts:124-127`。
- 入口限制：只有暖方会调用（`ai-draft.ts:197`），冷方在 `waitingForPickYield` 时直接返回 `false`（`ai-draft.ts:202`）。
- 落子：`handlePickYield` 只翻 `yieldedPick` 标志（`local-match.ts:89-103`），序列由 `pickSequenceFor` 反查。

**配置项 vs 硬编码**：这一整段没有任何配置项。60 / 12 / 5 / 4 四个数字不登记在 `ai-config.ts`，也不受 `validateAiConfig()` 校验。

### 2.3 抓将评分（`draftScore`）的六项与量纲

`ai-draft.ts:67-90`：

| 项 | 函数 | 量级（实测，brawl 池 16 人） | 来源表 |
| --- | --- | --- | --- |
| `base` | `scoreGeneral` (`ai-draft.ts:138-153`) | `maxHp×10 + Σ skillScoreOf(skill) + 类型分`，3 血额外 −6；池内极差以附录 A 探针为准 | `SKILL_SCORE` / `skillScoreOf`（`local-ai.ts:363-625`） |
| `synergy` | `synergyBonus` (`ai-respond-helpers.ts:70-74`) | `Σ synergyWeight`，封顶 12 | `SYNERGY` `general-meta.ts:200-351`（经 `synergyWeight` `365-367`） |
| `denial` | `denialBonus` (`ai-respond-helpers.ts:77-81`) | `min(10, round(1.2 × max synergyWeight))` | 同上 |
| `composition` | `compositionBonus` (`ai-respond-helpers.ts:87-97`) | 缺口 +14，同定位重叠 −3/个 | `GENERAL_ROLES` `general-meta.ts:8-186` |
| `counter` | `counterBonus` (`ai-respond-helpers.ts:105-110`) | `1.5 × max matchup`，matchup ∈ [−2.5, 2.5] → ±3.75 | `positionScore.matchup` |
| `position` | `pickValue(...).deployGain` (`position-score.ts:432-448`) | 原始值池内极差 9，**×0.5** 后极差 **4.5** | `POSITION_WEIGHTS` `position-score.ts:200-225` |

总分（`ai-draft.ts:88`）：`base + synergy + denial + composition + counter + 0.5 × position`。
再加一步抢人前瞻（`ai-draft.ts:226-235`）：`+ 0.4 × (rivalNow.score − rivalAfter.score)`，`RIVAL_STEP_WEIGHT = 0.4`（`ai-respond-helpers.ts:113`），仅当 `rivalPicked.length > 0`。

实测首抓拆解（冷方、无已选/对手，brawl 池前 16 名）：

```
   75.4  base=  67.0 position(raw)=  16.8 position×0.5=   8.4 ... (xushao_jie)
   73.2  base=  64.0 position(raw)=  18.3 position×0.5=   9.2 ... (caorui)
   68.7  base=  60.0 position(raw)=  17.3 position×0.5=   8.7 ... (liuxie)
```

结论：位置项只值 4.5 分极差，**不足以修正 base 的 32 分极差**；实际首抓几乎完全由「体力 + 技能条数 + 类型」决定。

### 2.4 对手下一抓的预测（`predictRivalPick`）

`ai-draft.ts:101-114`：`scoreGeneral(g) + synergyBonus(g, rivalPicked) + denialBonus(g, myPicked)`，**不含**`composition` / `counter` / `position`。注释（`ai-draft.ts:97-100`）给出的理由是抓将阶段每候选都要预测一次，336 种布阵枚举会把决策拖慢一个量级。

这条设计导致两个口径差：
1. 预测对手时用「薄分」，自己选人时用「厚分」，`denialStep` 是两个不同尺度的差；
2. `denialStep` 只在对手已选人后启用（历史修复 AI-P0-8，见 `CHANGELOG.md 的问题修复台账`）。

### 2.5 布阵（`aiDraftRaw` 的 DEPLOY 分支）

- 入口条件：`picked.length >= 3`、本阵营尚未部署（`ai-draft.ts:250-256`）。
- 上下文：`ctx = { faction, pickStep: 16, team: picked, rival: rivalPicked }`（`ai-draft.ts:259`）。
- 枚举：`rankDeployments(picked, ctx, (def, pos, gctx) => positionScore(def, pos, {...gctx, matchupModel:'worst'}).total)`（`ai-draft.ts:263-264`）；`rankDeployments` 内部对每个 3 人子集把 `ctx.team` 换成该子集，配合分只在上阵三人之间计算（`position-score.ts:374-393`）。8 人 → `C(8,3)×3! = 336` 种。
- `matchupModel: 'worst'`：对手能力向量逐项取最大（`position-score.ts:279-281`），即按「对手摆出最克我方的座次」估算。
- 分数构成（`position-score.ts:296`）：
  `POSITION_BASE[slot] + POSITION_TRAIT_SCALE×Σ(traits×weights) + ROLE_SLOT_BIAS + SLOT_OVERRIDE + synergy(≤12) + matchup(±2.5)`
  - `POSITION_BASE`：`position-score.ts:228-235`（冷主 4 / 暖主 4.5 / 边锋 1.5–2.5）
  - `POSITION_TRAIT_SCALE = 0.85`：`position-score.ts:227`
  - 权重表：`position-score.ts:200-225`（六个座位各 8 个维度）
  - `ROLE_SLOT_BIAS`：`position-roles.ts:463-467`（肉盾主帅 −8/−11，菜刀主帅 −4）
  - `SLOT_OVERRIDE`：`position-roles.ts:413-456`（逐个武将的点名加成）
- 能力向量 `traitsOf`（`position-score.ts:162-196`）= 定位基础向量 `ROLE_TRAITS`（`position-roles.ts:41-49`）+ 体力修正 + 技能名正则命中 `SKILL_HINTS`（`position-score.ts:96-103`）+ 类型小分 + 武将级修正 `GENERAL_TRAIT_ADJUST`（`position-score.ts:114-150`，19 条），最后 clamp 到 0–10。

**注意**：布阵阶段**不叠加** `scoreGeneral`（base）。这否定了 docs 里的公式（见缺陷 D-05）。

### 2.6 模式选将（斗地主 / 欢乐成双）

| 项 | 斗地主 | 欢乐成双 |
| --- | --- | --- |
| 池 | `brawl` 去掉 `wenpin`/`zhugejin`（`landlord-draft.ts:8-13`） | 同一份剔除（`pair-draft.ts:9-14`） |
| 发池 | 6/5/5（`landlord-draft.ts:25-28`） | 5/5/5/5（`pair-draft.ts:26-34`） |
| AI 座位 | 人类当地主→AI 座 1、2；人类当农民→AI 座 0（`landlord-draft.ts:78-79`） | 人类阵营之外的另两席（`pair-draft.ts:68-70`） |
| 打分 | `draftScore(def, allyPicked, [], ...)` + 地主席位修正（`landlord-draft.ts:61,99,101`） | `draftScore(def, allyPicked, rivalPicked)`（`pair-draft.ts:50,100`） |
| 地主席位修正 | 只给队友用的技能按 `LANDLORD_SOLO_SKILLS` 扣分（`landlord-draft.ts:34-49`） | 无 |
| 点将池顺序 | `GENERALS` 定义顺序（`landlord-draft.ts:16-22`） | 同（`pair-draft.ts:17-23`） |
| trace | `setDraftTrace({phase:'pick'})`（`landlord-draft.ts:103-107`） | 同（`pair-draft.ts:104-108`） |

两个模式都**不传 `ctx`**，`draftScore` 里 `ctx?.faction ?? Faction.COOL`（`ai-draft.ts:77`）会固定落到冷方口径；`pickValue` 的 `pickStep` 固定 0（`ai-draft.ts:81`）。

### 2.7 选将阶段的配置清单

| 类别 | 名称 | 值/来源 | 位置 | 可被 `ai-config` 校验 | 可被补丁覆盖 |
| --- | --- | --- | --- | --- | --- |
| 数据表 | `SKILL_SCORE` | 715 条技能权重 | `local-ai.ts:363-668` | 否 | 否 |
| 数据表 | `FLANK_SKILL_SCORE` | 35 条 | `local-ai.ts:686-698` | 否 | 否 |
| 数据表 | `COMMANDER_FIT` | 147 条 | `local-ai.ts:701-735` | 否 | 否 |
| 硬编码 | `SYNERGY` 武将级配合 | 247 条，权重 4–8 | `general-meta.ts:200-351` | 否 | 否 |
| 硬编码 | `GENERAL_ROLES` 5 类定位 | — | `general-meta.ts:8-186` | 否 | 否 |
| 硬编码 | `POSITION_ROLE_BY_ID` 7 类定位 | — | `position-roles.ts:55-408` | 否 | 否 |
| 硬编码 | `ROLE_TRAITS` 8 维基础向量 | — | `position-roles.ts:41-49` | 否 | 否 |
| 硬编码 | `POSITION_WEIGHTS` 六座位×8 维 | — | `position-score.ts:200-225` | 否 | 否 |
| 硬编码 | `POSITION_BASE` / `POSITION_TRAIT_SCALE` | 4/4.5/…；0.85 | `position-score.ts:227-235` | 否 | 否 |
| 硬编码 | `ROLE_SLOT_BIAS` / `SLOT_OVERRIDE` / `GENERAL_TRAIT_ADJUST` | — | `position-roles.ts:413-467`、`position-score.ts:114-150` | 否 | 否 |
| 硬编码 | `CORE_FLOOR/GAP/PARTNER_WEIGHT/PARTNER_BONUS` | 60/12/5/4 | `ai-respond-helpers.ts:124-127` | 否 | 否 |
| 硬编码 | `RIVAL_STEP_WEIGHT` | 0.4 | `ai-respond-helpers.ts:113` | 否 | 否 |
| 硬编码 | 位置项系数 | 0.5 | `ai-draft.ts:88` | 否 | 否 |
| 硬编码 | 替补折算 | 0.12 | `position-score.ts:423` | 否 | 否 |
| 硬编码 | 3 血扣分 | −6 | `ai-draft.ts:128` | 否 | 否 |
| 硬编码 | 阵容缺口/重叠 | +14 / −3 | `ai-respond-helpers.ts:94-96` | 否 | 否 |
| 硬编码 | 克制系数 | 1.5 | `ai-respond-helpers.ts:109` | 否 | 否 |
| 配置 | 池版本偏好 | localStorage `POOL_PREF_KEY` | `generals.ts:4999-5024` | 否 | 否 |
| 配置 | 模式剔将 | `['wenpin','zhugejin']` | `landlord-draft.ts:8` | 否 | 否 |
| 配置 | 地主席位扣分表 | 12 条 | `landlord-draft.ts:34-43` | 否 | 否 |

**结论：选将链路没有一个参数进 `ai-config.ts` 登记表**（该表只登记出牌/搜索/留牌类，`ai-config.ts:37-98`），也无法通过 `ai-variant` 的 `thresholdFor` 覆盖（可用名只有 `PASS_SCORE`/`NEGATE_THRESHOLD`，`ai-variant.ts:14-16`）。

## 3. 战略目标制定

### 3.1 胜负前提与「身份」

- 本作**没有身份局**：`GameMode` 只有 `CLASSIC / DOUDIZHU / HUANLE_SHUANG`（`shared/src/types/cards.ts:35-39`），`grep -rn "国战\|identity\|guozhan" client/src` 只命中 `ai-taunt.ts` 的「主帅/地主身份」注释（`ai-taunt.ts:9,344-345`），没有主公/忠臣/反贼一类的推断代码。
- 所以「阵营目标」= `Faction.WARM/COOL` 直接给定（`local-match.ts:44-53`），「身份」= `SeatRole.COMMANDER/FLANK_A/FLANK_B`（`local-match.ts:154-158`）。
- 胜负口径集中在 `lethal.ts:112-124` `killEndsGame`：
  - 经典：杀掉**主帅**即胜；
  - 斗地主：地主（暖）阵亡即农民胜，农民全灭才地主胜；
  - 成双：某方**全员**阵亡才结束。
- `ai-taunt.ts:345-354` 的 `identityValue`（主帅/地主单列一档）只参与嘲讽向量，**不参与** `enemyRankScore`（`ai-policy.ts:220-231` 只用 `threat`），主帅价值由 `+40` 常数单独表达（`ai-policy.ts:221`）。

### 3.2 战略层 `analyzeStrategy`

`ai-strategy.ts:43-172`，只用公开信息（座位、体力、手牌数、结构化日志 `meta`）：

1. 读最近 ≤48 条 `use`/`damage` 事件，回看上限 400 行（`ai-strategy.ts:16-18, 69-77`）；
2. 同名武将无法判定归属时宁可不计（`ai-strategy.ts:52-63`）；
3. 伤害行按「我方挨打」计入 `pressure[seat] += 2`（`ai-strategy.ts:87-95`）；敌方出手对己方目标 `+1`（`ai-strategy.ts:115-118`）；
4. 我方本回合出手次数记 `ourHits`，**只认当前大回合**（`ai-strategy.ts:101-112`，`sameRound` 见 `86`）；
5. 集火目标：`enemyRankScore(g, {threat, backfire: hp≤1?0:damageBackfire, hits})` 取最大（`ai-strategy.ts:122-136`）；
6. 对手核心：`hp×3 + hand×2 + (rolesOf includes 'core' ? 8) + (主帅 ? 4)`（`ai-strategy.ts:139-151`）；
7. 被针对最狠的己方座位（`153-160`）；
8. 对手攒牌：平均手牌 ≥2.5 且近期出手 ≤1（`163-166`）。

产出被消费的位置：

| 字段 | 消费点 |
| --- | --- |
| `focusIndex` | `local-ai.ts:1071`（进目标层）、`953`（敌方排序加权）、`1081` |
| `pressureIndex` | `local-ai.ts:1084-1088`：主帅被压 `tempo.defense += 10`，自己被压 `+8` |
| `enemySaving` | `local-ai.ts:1090`（`tempo.hold += 8`）、`2353`、`2694`（决斗/关键锦囊打折） |
| `teamCommitment` | 仅 trace 与检查（`_checks-ai.ts:514-524`） |
| `enemyCarryIndex` | **无消费点**（见 D-10） |

### 3.3 目标层 `detectObjective`

`ai-objective.ts:67-138`。一次只产出一个最高优先级目标，候选按 `priority` 降序取第一条（`136-137`）：

| # | kind | 触发条件 | priority | 推荐序列（`sequence`，命中即加权） |
| --- | --- | --- | --- | --- |
| 1 | `focus-core`（斩杀） | `focus` 存在 且（`commanderKill` 或 `killWindow && focus.hp ≤ 2`） | 120（主帅）/ 100 | `wine, slash, lihuo, longdan, wusheng, duel, fire_attack, barbarians, arrows` |
| 2 | `break-ally-delayed` | 任一存活队友判定区有乐/兵粮/闪电（`53-61`） | 105（队友是主帅）/ 95 | `dismantle_ally, steal_ally` |
| 3 | `limit-enemy-next` | 某敌人 `actsThisRound && threat > 0` 且未被延时 | 85 | `overindulgence, supply_shortage, dismantle, steal, borrow_sword` |
| 4 | `protect-ally` | 队友 `hp ≤ 1`，或 `hp ≤ 2 && hand ≤ 2` | 75 | `peach_garden, harvest, equip_armor, equip_plus_horse, steal_ally` |
| 5 | `focus-core`（常规） | 有集火目标 | 55 | 同 #1 |

输入 `ObjectiveContext`（`ai-objective.ts:27-34`）在 `local-ai.ts:1070-1077` 组装：
- `focusIndex`：战略层集火目标；
- `plans`：`enemyPlans`，`threat` 由 `ai-memory.ts:535-542` 算出（伤害×10 + 手牌量 + 连弩/咆哮 + 主帅 +3 + 即将行动 +4，再 ×10 取整）；
- `killWindow`：`enemies.find(lethalOf(index).lethal)` 存在即可（`local-ai.ts:1039-1040`）；
- `commanderKill`：敌方主帅 `lethal`（`local-ai.ts:1067-1068`）。

### 3.4 目标如何落到具体动作

四个叠加点（都在 `local-ai.ts`）：

1. **目标座位加权**：`preferredTarget = objectiveFocusIndex(objective, enemies) ≥ 0 ? 它 : strategy.focusIndex`（`1080-1081`）；保护/解延时类返回 `-1`（`ai-objective.ts:44-51`）。
2. **座位够得着才加权**：`focusTarget = reachableFocus(preferredTarget, inRangeFoes)`（`1104`，`ai-policy.ts:237-240`），命中 `+12`（`1105`）。
3. **目标序列加权**：`offer()` 内 `at = sequence.indexOf(key)`，命中给 `round(priority × 0.25 × max(0.4, 1 − at×0.1))`（`995-998`）——priority 120 的首位动作 +30，序列第 5 项 +18，priority 55 的常规集火首位只有 +14。
4. **斩杀窗口硬补丁**：`KILL_OFFER_KEYS` 命中 `+120`（`1003`，表见 `151-157`，常量 `160`），装备键 `−120`（`1007`）。注释 `999-1007` 明确写了动机：目标层约 +25 的加权压不过「+1 马 70 / 武器 burst +50 / 五谷 90 / 铁索重铸 78」，导致 missed-kill。

另外目标座位在**目标评分**里再加一层：`terms()` 里 `state.generals.indexOf(target) === preferredTarget ? OBJECTIVE_TARGET_BONUS(8) : 0`（`local-ai.ts:1097-1099`，常量 `ai-objective.ts:37`）。

### 3.5 存活 / 控场倾向（回合级气质）

`matchTempo`（`ai-policy.ts:102-134`）给出 `burst/control/output/defense/hold` 五档：

| 条件 | 修正 | 位置 |
| --- | --- | --- |
| 我方是先手方（`firstMover === faction`） | burst +30 / control +15 / output +5 / defense +20 / hold 0 | `ai-policy.ts:108-117` |
| 后手方 | burst 0 / control +20 / output −10 / defense 0 / hold +10 | 同上 |
| 我方主帅 `hp ≤ 2` | defense +30 / burst −20 / hold +30 | `ai-policy.ts:118-122` |
| `killWindow` | burst +10 | `ai-policy.ts:123` |
| `commanderKill` | burst +30 / output +10 | `ai-policy.ts:124-127` |
| 敌方有虚弱目标（`isWeak`） | burst +6 | `ai-policy.ts:130` |
| 我方有虚弱目标 | defense +6 | `ai-policy.ts:131` |

在 `aiPlayOne` 里继续叠：主帅被压 `+10`、自己被压 `+8`（`1084-1088`）、对手攒牌 `hold +8`（`1090`）、我方剩余行动数多 `burst +6` / 少 `defense +8`（`1107-1109`）、对手预计伤害 `defense += min(18, round(incoming×8))`（`1113-1114`）。

留牌侧同源：`buildKeepContext` 的 `killWindow`（`ai-keep-context.ts:111`）让杀 +23、酒 +18、武器 +5、−1 马 +3（`174-183`）；`hpPressure`（`113-121`）在有压力时闪 +10。

### 3.6 战略/目标层的配置清单

| 类别 | 名称 | 值 | 位置 | 可配置 |
| --- | --- | --- | --- | --- |
| 硬编码 | 目标优先级 | 120/105/100/95/85/75/55 | `ai-objective.ts:75,88,103,117,128` | 否 |
| 硬编码 | 目标序列加权系数 | 0.25、`max(0.4, 1−at×0.1)` | `local-ai.ts:997` | 否 |
| 硬编码 | 目标座位加分 | 8 | `ai-objective.ts:37` | 否 |
| 硬编码 | 集火加分 | 12 | `local-ai.ts:1105` | 否 |
| 硬编码 | 斩杀窗口加分/装备扣分 | ±120 | `local-ai.ts:160,1003,1007` | 否 |
| 硬编码 | 斩杀键表 | 21 个 key | `local-ai.ts:151-157` | 否 |
| 硬编码 | 敌排序分 | 主帅 40、威胁×12、失血×6、hp≤1 +35、空手×4、已投入×4、focus +10 | `ai-policy.ts:220-231` | 否 |
| 硬编码 | 目标公式缩放 | `TARGET_SCALE = 0.15`，输出 clamp[−10,28] | `ai-policy.ts:24,198` | 否 |
| 硬编码 | 节奏气质 | 见 §3.5 | `ai-policy.ts:102-134` | 否 |
| 硬编码 | 压力/攒牌修正 | +10/+8/+8，incoming×8 | `local-ai.ts:1084-1114` | 否 |
| 配置 | `PASS_SCORE` | 20 | `ai-policy.ts:18`，登记 `ai-config.ts:39` | **是**（补丁 threshold，`local-ai.ts:3180`） |
| 配置 | `NEGATE_THRESHOLD` | 45 | `ai-policy.ts:20`，登记 `ai-config.ts:41` | **是**（`local-ai.ts:4019`） |
| 配置 | `PLAN_BONUS` | 4 | `ai-policy.ts:22`，登记 `ai-config.ts:43` | 仅登记 |
| 配置 | 实验开关（`kill_expectimax` / `opponent_expectimax` / `damage_appetite` …） | 默认关 | `local-ai.ts:1046-1063`，读取 `ai-variant.ts:205-208` | 是（补丁 `experiments`） |
| 数据表 | `BASE_SCORE` / `EQUIP_BASE` | 见 `ai-policy.ts:27-68` | 同 | 否（只能被 `priority` 补丁改写单个 key） |

## 4. 缺陷清单

> 每条给出「现象 → 证据 → 影响」。证据为 `文件:行号` 或可复现命令与输出（脚本见附录 A）。

### D-01 主帅/前锋适配表是死表（`COMMANDER_FIT` 等 4 张表无人调用）

- 现象：`scoreGeneralForRole`（`ai-draft.ts:132-150`）是唯一读取 `COMMANDER_FIT` / `FLANK_SKILL_SCORE` / `PRESSURE_COMMANDERS` / `SUPPORT_COMMANDERS` 的函数，但它**没有任何调用点**：`local-ai.ts:62` 只是 `import`，`local-ai.ts:77` 只 re-export 了别的函数。
- 证据：
  - `grep -rn "scoreGeneralForRole" client/src client/checks` → 仅 `ai-draft.ts:132`（定义）与 `local-ai.ts:62`（导入），无调用；
  - `COMMANDER_FIT` 只覆盖池内一部分武将（覆盖率以附录 A 探针对当前池的输出为准）；
  - 实盘布阵走的是 `positionScore`（`ai-draft.ts:263-264`），完全不读这几张表。
- 影响：维护者按「主帅适配」改这四张表（例如新增主帅先验）会得到零效果；表内容与 `ROLE_SLOT_BIAS`/`SLOT_OVERRIDE`（`position-roles.ts:413-467`）长期双轨漂移。附带风险：`scoreGeneralForRole` 的 `faction === COOL → PRESSURE_COMMANDERS` 等分支永远不会被任何检查覆盖。
- **2026-12-05 更新（已修）**：`roleFitOf`（原 `scoreGeneralForRole` 拆出的适性增量）接进布阵回调，`COMMANDER_FIT` 补齐。
  - 调用点：`ai-draft.ts` 的 DEPLOY 分支，`rankDeployments(picked, ctx, (def, position, groupCtx) => positionScore(...).total + deployRoleTerm(def, position, aiFaction))`；
  - 折算：`deployRoleTerm = clamp(roleFitOf/4, ±6) × ROLE_FIT_WEIGHT(0.25)`，单项最大摆动 ±1.5 分，只做近似并列的取舍，位置适配仍由标签分主导（实测 60 组随机三人阵只有 6 组主帅变化，纯 `positionScore` 时是 0 组）；
  - 覆盖率：`COMMANDER_FIT` 由 71 条补到 152 条，乱斗池定位含 support/tank 的 76 名武将**全部**有先验，0 缺口；
  - 顺手修 3 条死键：`wolong` / `lusu` / `taishici` 改为 `wolong_jie` / `lusu_jie` / `taishici_jie`。
  - 门禁：`_checks-ai-b.ts` 的「[主帅角色先验]」段五条断言（候选无缺口 / 无死键 / 支援将主帅先验高于输出将 / 前锋位互补 / 折算不超 ±1.5），以及 `_checks-ai.ts` 的「布阵采纳角色先验」+「角色先验只做近似并列的取舍」两条布阵断言。

### D-02 `PositionContext.pickStep` 是死参数，轮次折扣根本没实现

- 现象：`position-score.ts:34` 声明 `pickStep?: number`（注释「抓将步数，0 为首抓」），但 `positionFit`/`teamValue`/`pickValue`/`rankDeployments` 全都没有读它。
- 证据：
  - `grep -n "pickStep" client/src/engine/position-score.ts` → 只有 `34:`（声明）；
  - 调用方仍在认真传值：`ai-draft.ts:81`、`ai-draft.ts:259`（`pickStep: 16`）、`_position-check.ts:117`；
  - `docs/design/position-scoring.md:191-199` 写「如果末抓仍过度追求位置分，可以按 `pickStep` 再乘折扣」——即文档自己也承认没实现。
- 影响：首抓/末抓除 `base` 与替补 12% 外口径完全一致。实测首抓 `position×0.5` 极差 4.5 而 `base` 极差 32（附录 A），末抓的位置项同样只能提供 4.5 分级别修正，抢人/补位信息主要靠 `denial`/`composition` 承担。这也是「修改 pickStep 却测不出任何变化」类误判的根源。

### D-03 `SKILL_SCORE` 覆盖率不足，强度分退化为「体力×10 + 技能条数」

- 现象：`scoreGeneral` 用 `SKILL_SCORE[skill.id] ?? 6`（`ai-draft.ts:120`）。池内技能登记覆盖率约四成，大量武将的**全部技能**都未登记（具体技能数、武将数随池变化，以附录 A 探针输出为准），其 base 等价于 `maxHp×10 + 6×技能数 + 类型分`。
- 证据：附录 A 探针输出（数字为撰写时对当时池的快照，换池后随之变化）
  - 技能命中率与未命中技能清单
  - 全部技能均未登记（评分退化为 6 分/技能）的武将清单
- 影响：
  - `base` 由体力与技能条数主导，3 血武将再固定 `−6`（`ai-draft.ts:128`），于是「3 血强辅助」在首抓系统性落后于「4 血技能条数相同者」——这与 `docs/design/position-scoring.md` 的定位口径、以及 `docs/general-strength-ranking.md:7` 的强度系数 K 同源放大；
  - 全部技能都未登记的武将之间 base 完全并列（同体力同技能数时）；抓将取最大用的是严格 `>`（`ai-draft.ts:237`），并列时胜出的是**洗牌后池中先出现的那一个**（`local-match.ts:55`），即同分排序由洗牌顺序决定；`decidePickYield` 的并列才用 `id.localeCompare`（`ai-draft.ts:178`）；
  - 历史记录 `docs/武将定位校验/武将定位校验报告.md:1213` 对同一现象有明确结论：「天命和平平无奇的被动同分」，本轮补登了 19 名（`local-ai.ts:494-525`），但覆盖率仍不足（以探针输出为准）。
- **2026-12-05 更新（已修）**：`scoreGeneral` 改为走 `skillScoreOf`（显式登记 → 按 `skillBaseId` 继承界/竞形态的基技能分 → 6）。同时补齐乱斗池缺口：主动/限定/觉醒 115 条、锁定技 75 条，`SKILL_SCORE` 由 325 条增到 513 条，删掉两条指向已改名技能的死键（`xujing_yuxu` / `xujing_shijian`）。
  - 现状：乱斗池 678 个技能 id 里，**678 个全部登记**（含 `grantedSkills`），`SKILL_SCORE` 由 325 条增到 715 条；202 个被动技按「触发频率 × 单次收益」分 6/8/10/12/14/16 六档逐条定价，只剩纯负面被动留在 6 分。
  - 门禁：`_checks-ai-b.ts` 的「技能权重覆盖」段四条断言——乱斗池技能（含被动）无缺口（678/678）、表内无死键、未登记的 skill id 落默认分、界形态继承基分（摘掉继承逻辑会 FAIL，实测过）。
  - 顺手影响 139 名乱斗武将的 `base`（单将最高 +22，如 `caomao_sp` / `wangyun_zu` / `liyan` / `duyu`），3v3 自对弈固定 20 局的 hashAgg 由 `2d36b1aaae503514` 变为 `7a59f139033820d2`；这是选将不同所致，非结算回归。

### D-04 三套定位口径并存，抓将阵容缺口判定用的是最旧那套（5 类）

- 三套口径：
  1. `GENERAL_ROLES`（5 类，`general-meta.ts:8-186`）→ 抓将 `compositionBonus`、`ai-strategy` 的「对手核心」、`rolesOf` 缺省；
  2. `POSITION_ROLE_BY_ID`（7 类，`position-roles.ts:55-408`）→ 位置评分（全池覆盖，0 缺口）；
  3. `general-archetypes.ts`（8 大类 + 子流派 + 副标签多值，`12-40`、`79-81`）→ **AI 完全不 import**，只有 `checks/engine/_archetypes-check.ts` 与 `_position-check.ts` 使用。
- 证据：
  - `grep -rn "from './general-archetypes'" client/src client/checks` → 只有两个 check 文件；
  - `rolesOf` 缺省返回 `['core']`（`general-meta.ts:188-190`），池内缺登记数量见附录 A 探针输出；
  - 实测：`compositionBonus('machao', ['xushao','dengzhi']) = 0`，而 `compositionBonus('machao', ['liubei','huatuo']) = 14`（附录 A）：两名 3 血辅助（`position-roles.ts:95-96` 记为 `support`）因为缺 `GENERAL_ROLES` 被 `compositionBonus` 的 `roles.includes('damage')||includes('core')`（`ai-respond-helpers.ts:90`）算成**两个输出位**，于是「缺输出 +14」被误判为已补齐；
  - `ai-strategy.ts:141` 的「对手核心」同样把缺登记的武将全部当作 `core`，`+8` 恒定成立，核心识别退化为「谁血多牌多」。
- 影响：`docs/武将定位校验/` 已经把多值标签作为事实源，但 AI 抓将/战略仍跑在旧 5 类表上。这是**与具体将池无关的流程缺口**：任何池扩充或换池，都必须同时补 `GENERAL_ROLES` 与 `POSITION_ROLE_BY_ID`，并以 `auditGeneralTables()` 的缺口数作为门禁（`_checks-ai.ts` 的「定位表/布阵表缺口不扩大」断言即为此设）；只补其中一张、或依赖 `rolesOf` 的 `['core']` 缺省，都会让新武将静默算作输出/核心。

### D-05 布阵完全无视武将强度，且与文档公式不符

- 现象：`ai-draft.ts:263-264` 只把 `positionScore(...).total` 传给 `rankDeployments`，没有加 `scoreGeneral`。
- 证据：
  - 代码：`rankDeployments(picked, ctx, (def, position, groupCtx) => positionScore(def, position, {...groupCtx, matchupModel: 'worst'}).total)`（`ai-draft.ts:263-264`）；
  - 文档：`docs/design/position-scoring.md:206` 写的是 `DeployScore = Σ [Base(gᵢ) + PositionScore(gᵢ,pᵢ)]`；
  - 实测（附录 A）：8 人池按 base 取最强后部署，`最强 3 人 = dongzhuo(109), simayi_shen(98), xuncai_zu(97)`，而`实际首发 = simayi_shen, lvbu_jie, liubei_shen`；`替补中最强 = dongzhuo(base 109, 角色 tank)`。
- 影响：抓将用 `base + position`（强度主导），布阵只用 `position`（座次主导），同一武将在两个阶段价值可以反向。base 第一的武将进替补是这个口径的必然结果，不是偶发。注释（`ai-draft.ts:260-262`）解释了动机（避免「先挑三个最强再排位」），但代价是文档公式与实现不符、且 `_position-check.ts` 也没有断言能发现这一点。

### D-06 模式抓将不传 `ctx`：冷暖口径被抹平，且位置项在无座次概念的模式里仍计价

- 现象：`landlord-draft.ts:61,99,101` 与 `pair-draft.ts:50,100` 调用 `draftScore(def, allyPicked, rivalPicked)` 时**没传第四个参数 `ctx`** → `faction` 落到 `Faction.COOL`（`ai-draft.ts:77`），`pickStep` 落到 0（`ai-draft.ts:81`）。
- 证据（附录 A）：`# 模式抓将（不传 ctx，默认冷方）与暖方口径：16/16 名候选分数不同，最大差 5.05`。
- 影响：
  - 欢乐成双是四方对称局（`pair-match.ts:25-30`），冷暖座次没有主帅/边锋之分，却仍按冷方 `POSITION_WEIGHTS`（`coldCommander/ coldFlankA/ coldFlankB`）计位置项；
  - 斗地主是单将局，`position` 项在语义上不成立（实测首抓原始值 16–21、×0.5 后 8–10，足够翻转同分排序），只能当噪声；
  - 两个模式的位置项都进入 `draftScore.total`，与 `base` 同权，量级虽小但会改变同分排序。

### D-07 斗地主 AI 完全不做对手建模（`rivalPicked` 恒为空）

- 现象：`landlord-draft.ts:61`（`pickBestForPool`）、`:99`（trace 打分）、`:101` 调用时都传 `[]` 作为对手；而同一文件 `83-89` 明明从 `pick.picked` 收集了「各席位已选」用于 `allyPicked`。
- 证据：`draftScore(def, allyPicked, [], seatBonus)` / `pickBestForPool(pool, allyPicked, [], seatBonus)`（`landlord-draft.ts:61,99,101`）；对照 `pair-draft.ts:81-89` 有完整的 `rivalPicked` 收集。
- 影响：斗地主三方同池可选（`landlord-draft.ts:78-95` 会从全池兜底），对手已抢的搭档本可被抢回来，但 `denialBonus`/`counterBonus` 恒 0（`ai-draft.ts:75,78` 输入为空时短路），AI 只会按自身强度挑人。这属于「模式文件漏改」，不是有意取舍：同文件的 `allyPicked` 收集路径说明作者知道 `pick.picked` 可用。

### D-08 成双模式没有 `COMMANDER`，战略层所有「主帅血线」逻辑永久失效

- 现象：`pair-match.ts:206` 给四名武将统一 `SeatRole.FLANK_A`，于是 `ai-policy.ts:109` 的 `find(g => g.seatRole === COMMANDER)` 恒 `undefined`，`(commander?.hp ?? 9) <= 2`（`118`）永不成立；`local-ai.ts:3990-3991` 的 `commanderLow` 同理恒 `false`；`enemyRankScore` 的 `+40`（`ai-policy.ts:221`）在成双里没有任何座位吃到。
- 证据：`grep -n "SeatRole\." client/src/modes/HappyPair/pair-match.ts` → 仅 `206:... SeatRole.FLANK_A`；`lethal.ts:112-124` 说明成双的胜负判定另走 `GameMode.HUANLE_SHUANG` 分支。
- 影响：成双模式下 AI 的防守倾向只剩「队友或自己 hp ≤ 1」（`local-ai.ts:1066` 的 `allies.some(hp≤1)` 与 `active.hp ≤ 1`），节奏表里最重要的 `defense +30 / burst −20 / hold +30`（`ai-policy.ts:118-122`）与现实脱节；斗地主则相反（地主 = `COMMANDER`，见 `landlord-match.ts:195`），同一套权重在地主局被 `+40` 放大，模式间不可比。

### D-09 目标层/斩杀层的数值全是硬编码，既不在 `ai-config` 也不可被补丁改写

- 现象：目标优先级（120/105/100/95/85/75/55）、序列系数（0.25）、`OBJECTIVE_TARGET_BONUS=8`、集火 `+12`、`KILL_WINDOW_BOOST=120` 全部写死；`ai-config.ts:37-98` 只登记出牌/搜索/留牌参数，`ai-variant.ts:14-16` 只允许 `PASS_SCORE`/`NEGATE_THRESHOLD` 两个可调名。
- 证据：`ai-objective.ts:75,88,103,117,128`；`local-ai.ts:997,1099,1105,160,1003,1007`；`ai-config.ts:37-98`（无任何 `objective.*`/`draft.*` 条目）；`ai-variant.ts:14-16`。
- 影响：`KILL_WINDOW_BOOST` 这类「一次性覆盖所有非伤害动作」的常量，其正确性依赖 `EQUIP_BASE`/`BASE_SCORE` 的具体取值（注释 `local-ai.ts:999-1007` 记录过一次 missed-kill 事故）。任何人调高装备分或新增高价候选键（如新的 90+ 铺牌动作）都可能重新打开这个洞，而 `validateAiConfig` 与 `_checks-ai` 都不会报警。

### D-10 死字段 / 死局部变量

| 符号 | 位置 | 现状 |
| --- | --- | --- |
| `enemyCarryIndex` | 计算 `ai-strategy.ts:143-151`，返回 `169` | 无任何消费点（`grep -rn enemyCarryIndex client/src` 仅 4 处，都在 `ai-strategy.ts`） |
| `damagePotential` | 计算 `local-ai.ts:1042` | 注释说「供复盘与贴延时前的判断使用」，实际无引用 |
| `PositionScore.faction` | 恒赋 0，`position-score.ts:317` | 无消费方（`grep "\.traitFit\|\.roleBias\|\.override" client/src` 空） |
| `PositionContext.pickStep` | 见 D-02 | 死参数 |

影响：`enemyCarryIndex` 与「对手核心是谁」在文档/报告里被视为已实现能力，实际只有 `focusIndex` 生效；易误判为「AI 已会识别核心」。

### D-11 检查体系对选将链路几乎无覆盖，缺陷 D-02/D-04/D-06/D-07 不会被 CI 发现

- 现状断言：
  - `_checks-ai.ts:140-172`：首抓强度、补位、抢搭档、让先、让先后序列；
  - `_checks-ai.ts:1630-1652`：`predictRivalPick` 与 `worst` 对位；
  - `_position-check.ts`：位置职责校准 + 3 条抓将评分断言（克制/阵容完整/联动）。
- 缺口：
  1. 模式侧只断言「池形状 / 地主席位扣分方向」（`_checks-ddz.ts:60-78`、`190-205`；`_checks-pair.ts:35-37,52-53`），**不断言** `draftScore` 的 `ctx`/对手项口径，D-06/D-07 因此不可见；
  2. 没有断言「部署必须考虑 base」或「base 第一必须首发」——D-05 因此可以长期存在而与文档矛盾；
  3. 没有断言 `SKILL_SCORE`/`GENERAL_ROLES` 的**覆盖率或缺口不扩大**。历史上 `auditGeneralTables()` 有「梯度表缺口不扩大」分支，随 `GENERAL_TIER_SCORE` 整体删除而消失（`CHANGELOG.md 的问题修复台账`），现在只剩「定位表 / 布阵表」（`_checks-ai.ts` 的 `[选将表一致性]` 段）；
  4. 没有断言 `pickStep` 有实际效果（D-02），所以删掉/接上都不会红。
- 影响：这正是「分数口径改了但检查全绿」的结构性原因。

## 5. 与已知失败断言（报告 §12/§13）的关系

`docs/武将定位校验/武将定位校验报告.md:1097` 记录：当时 `_checks-ai.ts` 有 **3 项抓将分数相关失败**，另有 `_variant-check.ts` 2 项、`_checks-skills-1.ts` 1 项。

本次实测（`node scripts/run-engine-checks.mjs checks/engine/_checks-ai.ts`）：

```
[对手建模]
  ok   预测对手首选＝池内强度最高者
  ok   预测结果只来自候选池
  ok   抢走对手搭档后对手下一抓分数下降
  ok   worst 对位不高于平均对位
  ok   worst 对位影响位置总分
…
检查全部通过
```

`_position-check.ts` 同样全绿（`[抓将评分]` 3 条 + `位置评分检查全部通过`）。

因此：
- 当前**不存在**开着的抓将分数失败断言。与 §13 记录的两处改动（`SKILL_SCORE` 补登 19 条、`GENERAL_TIER_SCORE` 整表删除并重排强度尺度，见 `local-ai.ts:494-525`、`CHANGELOG.md 的问题修复台账`）同时段发生的，正是这 3 条断言的改写；实测现已全绿；
- 但那 3 项断言的**修复方式**是「换一组等价数据让断言继续成立」（`CHANGELOG.md 的问题修复台账` 原文：「因评分尺度变化，`[选将]` 段 4 条抓将断言换了等价数据…断言口径不变」）。这解释了 D-03/D-11：断言只校验「首抓拿郭嘉/补辅助/抢搭档」这类**方向性**结论，不校验评分的**组成**（`SKILL_SCORE` 覆盖率、`base` 与 `position` 的量级关系），所以 D-03（覆盖率不足）与 D-02（死参数）都不会让检查变红；
- D-01/D-04/D-05/D-06/D-07 属于「口径类」缺陷：现象可由代码与实测直接证明，但都没有对应断言，修与不修都不改变 CI 结论——这与报告 §12 留下的三条失败同一性质，只是这次没有断言兜住。

## 6. 建议的修复顺序（本文不实施）

1. **先补齐检查，再动数值**：为 `SKILL_SCORE`/`GENERAL_ROLES` 加「缺口不扩大」断言（恢复被删的 `tier` 分支思路），为模式 `draftScore` 加「传 ctx 与否分数差 = 0 或显式声明忽略位置项」的断言。否则后续任何口径统一都不可验证。
2. **删或接**：`scoreGeneralForRole` + 4 张适配表（D-01）二选一；`pickStep`（D-02）要么接上轮次折扣，要么删掉参数避免误判。
3. **统一口径来源**：把 `compositionBonus` / `ai-strategy` 的核心识别切到 `POSITION_ROLE_BY_ID` 或 `general-archetypes`（D-04），给 `rolesOf` 的缺省值改成不参与缺口判定（`[]` 或显式 `'unknown'`），避免缺登记的武将静默算作输出/核心。
4. **模式分支**（D-06/D-07/D-08）：模式抓将显式传 `ctx`（或明确不传并注释「位置项已按模式关闭」）；补斗地主的 `rivalPicked`；给成双单独的模式级防守判定，不再依赖 `SeatRole.COMMANDER`。
5. **目标层数值登记**（D-09）：把 120/105/85/75/55、`OBJECTIVE_TARGET_BONUS`、`KILL_WINDOW_BOOST` 移进 `ai-config.ts` 并对「斩杀价 > 任意铺牌/装备价」加一条关系断言（`macro.clamp = leaf_scale/(2×unit)` 已经是这种「关系断言」的先例，见 `ai-config.ts:51`）。

## 附录 A：统计探针（在任意池上运行；脚本不入库）

由于仓库检查脚本只接受 `client/` 内的相对入口，探针写在会话临时目录，用 esbuild 打包后执行（不改仓库文件）：

```bash
cd client
node -e "
const { build } = require('esbuild')
const base = '<scratchpad>/'
build({
  entryPoints: [base + 'analyze.ts'],
  bundle: true, platform: 'node', format: 'cjs',
  outfile: base + 'analyze.cjs',
  absWorkingDir: process.cwd(),
  nodePaths: ['<repo>/node_modules'],
  alias: { '@engine': '<repo>/client/src/engine' },
}).then(() => console.log('built'))
"
node <scratchpad>/analyze.cjs
```

探针内容（全部只读调用导出函数）：`getGeneralPool(<池名>)`、`scoreGeneral`、`draftScore`、`coreScoreOf`、`decidePickYield`、`compositionBonus`、`rankDeployments`、`SKILL_SCORE`、`GENERAL_ROLES`、`POSITION_ROLE_BY_ID`。把 `getGeneralPool` 的参数换成任意池即可横向比较，覆盖率与缺口都按该池实时计算。

关键输出的字段（撰写时对当时池的快照，数字随池与登记情况变化，不要当成固定基准）：

```
# 池规模 = 所选池的实际大小（与全量 GENERALS 分开统计）
# SKILL_SCORE: 池内技能命中数与命中率
# 全部技能均未登记（评分退化为 6 分/技能）的武将清单
# 池内缺 GENERAL_ROLES 的武将清单
# 池内缺 POSITION_ROLE_BY_ID（回退旧定位）的武将清单
# COMMANDER_FIT 覆盖池内武将的比例
# 池内 base 极差；position×0.5 极差
# 模式抓将（不传 ctx，默认冷方）与暖方口径的分数差
# decidePickYield 抽样：让先 / 先选次数
# 部署：按 base 取最强的 3 人 vs 实际首发
compositionBonus('<输出位武将>', ['<缺登记武将>','<缺登记武将>']) = 0
compositionBonus('<输出位武将>', ['<有核心标签的武将>','<有核心标签的武将>']) = 非 0
```

其中「让先」抽样里出现过「两个核心差距小于 `CORE_GAP`」仍判「两个核心」的池——即把头名核心让给对手（对手先抓），换成自己连拿第二、第三名。`CORE_GAP`（`ai-respond-helpers.ts`）与 `base` 极差不是一个尺度，这一条在 §4 未单列，可与 D-03 合并处理。
