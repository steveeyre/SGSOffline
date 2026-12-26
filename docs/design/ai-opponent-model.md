# 对手手牌与牌池推断模型

规则 AI 不能读取暗牌和牌堆顺序，只能根据公开信息估计“对面手里可能有什么”。这条链路由四个模块组成：

- `client/src/engine/ai-memory.ts`：明牌记忆、剩余牌池（含花色）、单人手牌分布、团队资源、对手下回合预测。
- `client/src/engine/hand-tendency.ts`：留牌倾向乘子（牌型 + 花色）、替代闪规则、超量弃置的抬高系数。
- `client/src/engine/public-events.ts`：公开的“没有响应”折减证据与“超量弃置”抬高证据。
- `client/src/engine/ai-determinize.ts`：按同一套权重把未知牌发到具体世界，供搜索层使用。

本文的“对手”指与 AI 不同阵营的角色。己方手牌对 AI 是已知信息，只有敌方暗牌需要推断。

## 0. 设计原则

- **只消费公开信息**：明牌、弃牌堆、装备区、判定区、手牌数、公开响应结果。不读牌堆顺序、不读暗牌。
- **先验来自牌池，个体只做乘子**：未知手牌首先服从剩余牌池密度；武将差异只改变“同一张牌被留下的相对可能”，不直接指定手牌内容。
- **概率与事实分开**：明牌是事实，`atLeastOne` 是概率；一次“没出闪/没出杀”只是证据，不是“确定没有”。
- **可解释**：每个结果都保留明牌数、未知数、使用的倾向权重与证据折减，便于复盘。

## 1. 评估表（generals-tags.xlsx）提供什么

评估表是人工维护的武将画像，不参与运行时计算；它给推断模型提供“这名武将的留牌结构可能偏离牌池多少”的线索。

| xlsx 列 | 对手牌推断的用途 |
| --- | --- |
| 主要定位 | 判断这名武将靠什么赢，决定它更可能留哪一类牌（菜刀留杀、回复留桃、控制留散牌等；散牌指装备、普通锦囊、酒等非核心牌） |
| 需牌情况 | 直接标出依赖的牌型；「需【杀】」「需【锦囊】」「需【桃】」等是最强的留牌信号 |
| 牌差能力 / 进攻能力 / 控制能力 / 防御能力 / 回复能力 | 判断手牌是资源、输出还是防御结构，避免对所有人套同一套密度 |
| 其他标签 | 卖血、给牌、展示、牌堆顶、3 血无防等行为标签，决定留牌与亮牌方式 |
| 技能联动 | 说明这张牌还能被哪些技能转化，用来核对 `cardFit` / `suitAffinity` 是否已有对应实现 |
| 十维 R/A/O/C/S/K/Q/G/D/X | 长期能力画像；`Q`（配合需求，越高越独立）与 `G`（配合供给）用于判断它多依赖队友、能给队友多少，不直接当单人留牌权重 |
| 版本 | 同名武将的不同版本可能分池；运行时以 `generalId` 为准，不按武将名合并 |

**重要**：xlsx 不进入前端产物。改表不会自动改变 AI 行为；要让推断生效，仍需在 `hand-tendency.ts` 的规则、`ai-synergy.ts` 的牌型适配或具体技能结算里落实现。表是口径来源，代码是执行来源。

## 2. 明牌记忆

`rememberCards(state, generalIndex, cards, source)` 记录“公开亮出、且仍可能在某人手里”的牌。`knownHand(state, generalIndex)` 返回记忆里亮过、此刻仍在该角色手上的牌；牌一旦离手，记忆自动作废。

当前调用点覆盖五谷丰登选牌、火攻展示、反间给出的牌、伪溃、裸衣、智愚、带砺、破竹等。这里不维护“技能名单”，只维护一条规则：

> 任何让牌面对所有玩家公开、且公开后仍留在某名角色手里的结算，都必须调用 `rememberCards`。

新增展示/亮牌类技能时：

1. 在结算处调用 `rememberCards`，`source` 写技能名，便于复盘；
2. 如果亮出的牌随后会被弃置或交给别人，先确认归属角色；
3. 在 `client/checks/engine/_checks-ai.ts` 的 `[记忆]` 段补一条“亮出后进入 `knownHand`、离手后作废”的检查。

明牌在 `guessHand` 里直接算作已知，不参与概率抽样。

## 3. 剩余牌池

`buildPoolView(state, playerId)` 用以下区域反推未知牌：

- 弃牌堆（`state.discard`，包含已使用、已打出、已弃置的牌）
- 五谷丰登可选池（`state.harvestPool`）
- 所有角色的装备区、判定区、武将牌上的牌（`generalPile`）、忠义牌
- 己方手牌（AI 自己知道）
- 敌方明牌（`knownHand`）

处理规则：

- **按 `id` 去重**：同一张牌可能同时出现在弃牌堆和某个公开区域，只扣一次。
- **转化牌按 `originalName` 计数**：国色、断粮等把方块闪/黑桃牌放进判定区或弃牌堆时，扣的是原始牌名，不是转化后的锦囊名。
- **虚拟牌不占实体牌**：`virtual` 牌跳过。
- **隐藏牌只减数量**：伏兵、粮等只公开“有几张”，不公开牌名；只减少 `unseen`，不进入按牌名的计数。

`PoolView` 暴露：

```text
unseen = max(1, DECK_SIZE - known.size - hidden.size)
left(kind) = max(0, KEY_CARD_COUNTS[kind] - 已公开的该类实体牌数)
rate(kind) = min(0.9, left(kind) / unseen)
blackLeft = round(DECK_SIZE × DECK_BLACK_RATIO − 已公开黑牌 − 隐藏牌 × 0.5)
blackRatio = blackLeft / unseen
```

- `unseen`：尚未被看到的实体牌数。
- `left(kind)`：某类关键牌还剩几张。
- `rate(kind)`：一张未知牌属于某类的概率。
- `seenCount` / `hiddenCount`：已见牌数与隐藏牌数。
- `played(kind)`：弃牌堆里已使用/已弃置的关键牌数量，只用于复盘和调试。
- `blackLeft` / `blackRatio`：未知牌里还剩多少黑牌、占比多少。倾国（黑牌当闪）、看破（黑牌当无懈）这类技能必须知道它，否则会把「黑牌充足」当成「没有闪」。

牌名口径只有一份：`deck-meta.keyKindOf`。`KEY_CARD_COUNTS.slash = 44` 是全部杀（普通 30 + 雷 9 + 火 5），牌池扣减、明牌统计与 `predictEnemyTurn` 的明牌杀数都走它；另立一份「只认普通杀」的映射会让火杀/雷杀进弃牌堆不扣 `left('slash')`，剩余杀数被系统性高估。

弃牌堆是“已使用/已弃置”的统一账本：使用后结算完的牌、弃牌阶段弃掉的牌、技能弃置的牌都会进入 `state.discard`。因此 `left(kind)` 会随弃牌堆增加而下降，`guessHand` 的未知手牌期望也随之下降；不需要按角色归属也能得到正确的剩余手牌边际分布。

`DECK_SIZE` 与 `KEY_CARD_COUNTS` 在 `client/src/engine/deck-meta.ts`。新增关键牌名时先登记到 `KEY_CARD_COUNTS`，否则 `PoolView.left` / `guessHand.keyCardOdds` 不会统计它。

## 4. 单人手牌分布

`guessHand(state, playerId, generalIndex)` 返回：

- `known` / `unknown` / `size`
- `expected[kind]`：整手牌里杀/闪/桃/无懈的期望张数
- `atLeastOne(kind)`：整手牌里至少有一张的概率（明牌有该类牌时直接为 1）
- `keyCardOdds[kind]`：关键牌名的期望张数（杀、闪、桃、酒、无懈、乐、兵、连弩、南蛮、万箭、五谷、桃园、决斗、火攻）
- `atLeastOneKey(kind)`：关键牌名至少一张的概率
- `knownRatio` / `confidence`：明牌比例与估计置信度（空手牌视为 1）
- `tendency`：本次使用的留牌权重，便于复盘

计算方式（花色权重用 `KIND_BLACK_SHARE`，闪/桃在牌堆里全是红牌，颜色对它们不生效）：

```text
unknown = size - known.length
colorOdds(kind) = KIND_BLACK_SHARE[kind] × tendency.black + (1 − 该占比) × tendency.red   // 闪/桃 = 1
perCard(kind) = tendency[kind] × colorOdds(kind)          // 非核心牌用 tendency.other
totalWeighted = max(1, Σ_{关键牌类} left(kind) × perCard(kind) + 其余张数 × tendency.other × colorOdds(other))

rate(kind) = min(0.95, left(kind) × perCard(kind) / totalWeighted)
expected(kind) = known(kind) + unknown × rate(kind) × evidence(kind)
odds(kind) = perCard(kind) / 其它牌的平均单张权重
```

至少一张不再用独立同分布，也不是旧实现的「把整池折成 deckSize/count 再超几何」，而是 **Fisher 非中心超几何精确解**（`weightedAtLeastOne`）：

```text
P(X=x) ∝ C(L,x) · C(U−L, n−x) · ω^x        // U = unseen，L = left(kind)，n = unknown
ω = odds(kind) × evidence(kind)             // 倾向与公开证据都乘在权重上
P(至少一张) = 1 − P(X=0)
```

ω=1 时与普通超几何完全一致（`atLeastOneChance`），所以没有留牌倾向的武将仍走同一条口径；证据乘在权重上，概率天然落在 [0,1]，不需要事后截断。

**替代牌（倾国 / 龙胆）**：只数实体【闪】会系统性低估甄姬、赵云。`DODGE_ALIAS_RULES` 把「黑牌可当闪」和「杀可当闪」并成一类：

```text
等效张数 = left(dodge) + 替代牌张数
等效权重 = 张数加权平均
union = weightedAtLeastOne(unseen, 等效张数, unknown, 等效权重 / 其它平均权重)
P(闪得住) = physical + (union − physical) × willingness     // 倾国 0.6、龙胆 0.7
```

`willingness` 表达「能闪 ≠ 会闪」：甄姬的黑锦囊同时是洛神与输出资源，牌多时常常宁可吃这一下。用整池黑牌直接当闪会算出「几乎必闪」（实测 0.999），折价后回到「明显高于常人」（实测 0.83 vs 普通武将 0.51）。

非核心牌归入 `other`，避免把四类核心牌的概率抬到 100%。

## 5. 公开的“没有响应”

`public-events.ts` 记录一次公开的“某人没有出闪/没有出杀/没有救桃/没有打无懈”。这类信息只能降低概率，不能证明手里一定没有。

- `noteDecline(state, generalIndex, kind, weight)`：引擎在公开的放弃分支调用，`weight` 为 0..1，越大越像“确实没有”。
- `declineOf(state, generalIndex, kind)`：读取该角色当前回合的证据。
- 证据只在该回合内有效；记录后该角色手牌变多（又摸过牌），证据自动作废。
- 同一回合内多次同款放弃，取“最像真没有”的一次。
- `guessHand` 只对 `dodge` / `slash` / `peach` / `negate` 四类应用证据；折减因子为 `1 - weight`。

调用点按“公开响应结果”分布：闪避窗口、借刀杀人/决斗的出杀窗口、求桃窗口、无懈窗口。新增响应窗口时，如果“放弃”对所有玩家可见，就应在该分支调用 `noteDecline`，否则 AI 会继续按牌池先验高估对手。

## 5.1 公开的“超量弃置”

弃牌阶段因超出手牌上限而弃掉一张高价值牌，说明这类牌原本不止一张：**弃桃则大概率还有桃；弃无懈说明整手牌的质量都在无懈之上**。这是正向证据，与第 5 节的“放弃”方向相反，且推理是单向的——只抬高「仍有这类牌」，不推断「一定没有」。

- 记录：`turn-discard-phase.handleDiscard` 在弃牌阶段结算后对桃/无懈/闪调用 `noteSurplusDiscard`；主动使用、被拆被顺的牌不记录（那些只减少剩余张数，由 `poolView` 负责）。
- 读取：`surplusWeightOf(state, index, kind)`；只在「本回合或下一回合」内有效，目标空手立即作废（`SURPLUS_ROUND_WINDOW = 1`）。
- 折算：`hand-tendency.SURPLUS_BOOST`，乘子 = `1 + Σ 权重 × boost`
  - 弃桃：桃 +0.55（最强信号）
  - 弃无懈：无懈 +0.4，并对闪 +0.2、桃 +0.15、杀 +0.1（“牌很好”的外溢）
  - 弃闪：闪 +0.35、桃 +0.1
- 同一个乘子既进 `guessHand` 的 `odds`，也进 `ai-determinize` 的发牌权重：估计与采样始终是同一个模型。
- 台账随 `ai-sim` 的世界克隆一起携带（`exportSurplus / importSurplus`），断点续局不落盘（影响面只有一个窗口）。

## 6. 团队共享资源

桃和无懈不是个人资源：一名角色濒死时任何存活队友都能出桃救；锦囊结算时任何队友都能出无懈。只按单人手牌判断会系统性低估。

`teamResource(state, playerId, kind)` 合并**对手阵营**全队的 `guessHand`（调用方是 AI，`playerId` 属于己方；函数内部取 `g.faction !== 己方阵营`）：

- `members`：参与统计的存活对手数
- `known`：全队明牌里的张数
- `expected`：全队未知手牌的期望张数
- `atLeastOne`：全队至少一张的概率，按同一牌池一次抽 N 张的无放回联合估计（`groupAtLeastOne`）
- `hands`：全队手牌总数

`groupAtLeastOne(state, playerId, indexes, kind)` 的口径：这组人的手牌是从**同一个未知牌池**里一次性抽出来的一把牌，不是各自独立地抽同一个池子。

```text
N = Σ unknown_i
ω = Σ (unknown_i × odds_i) / N × Σ (unknown_i × evidence_i) / N
P = weightedAtLeastOne(unseen, left(kind), N, ω)
```

按 `1 − Π(1 − p_i)` 连乘会低估：牌堆密度低时差别不到 1 个百分点，但残局牌池收缩后差距明显。以「30 张未知牌、6 张桃、敌方共 15 张」为例，连乘给 0.905，联合给 0.993——这正是「暖二连时冷色方共 N 张牌多大概率有桃」要回答的问题。

使用约定：

- 判断“对面能不能救回濒死角色”用 `teamResource(..., 'peach')`；
- 判断“关键锦囊会不会被无懈”用 `teamResource(..., 'negate')`，`negateRisk` 已改为该口径；
- `guessHand` 的 `expected.peach` / `expected.negate` 只描述“这个人手里有多少”，不能代表全队；
- 己方团队资源不走 `teamResource`：己方手牌是已知的，用 `teamView` 统计实际张数。

`lethal.ts` 里还有两个按“目标阵营/敌方阵营”逐人合并的入口，服务斩杀与响应期望：

- `rescueChance(state, playerId, targetIndex)`：目标同阵营任一存活者手里有桃，就算可能救回；
- `enemyNegateChance(state, playerId)`：任一存活敌人有无懈，就算可能挡住锦囊伤害；
- `responseOdds` 把“闪/防具 → 桃救 → 无懈”三层折成 `land` 概率。

已使用的桃/无懈仍由 `poolView` 从剩余牌池扣除，因此全队 `expected` 会同步下降；阵亡角色不计入。

## 7. 留牌倾向

`handTendencyOf(general, ctx?)` 返回杀/闪/桃/无懈/其他/**红/黑**七个乘子，默认 1。它由两层相乘而成：

1. `ROLE_TENDENCY`：按 `general-archetypes.ts` 的主分类给的**类型基线**（菜刀留杀、防御留闪桃、回复留桃……），**全池武将都有流派登记，全部生效**（覆盖由 `_archetypes-check.ts` 守护）；副标签按 `ROLE_TAG_SHARE = 0.4` 折价计入。
2. `TENDENCY_RULES`：按技能 id 的**个案修正**（郭嘉留桃不留闪、甄姬留黑牌），只登记「技能让留牌结构明显偏离同类型常识」的结论。规则可以带 `focus` 分支，按队内集火余量给不同权重（目前只有空城）。

权重只作用于未知手牌，不改变明牌。多层命中时相乘，最后统一 clamp 到 `TENDENCY_CLAMP`（0.75–1.6）。逐类型、逐武将的分析与分批计划见 `docs/design/ai-keep-tendency.md`。

机制方向表、集中度 / 单花色维度的口径、从 xlsx 映射规则与新增武将检查清单统一写在 [ai-keep-tendency.md](ai-keep-tendency.md)。

## 8. 牌堆顶与花色线索

`rememberDeckTop(state, ids)` / `knownDeckTop(state)` 记录“自己排到牌堆顶”的牌（观星、恂恂一类）。这是精确信息，不是概率：

- 牌一旦离开牌堆（被摸走/弃置），`knownDeckTop` 自动作废；
- 断点续局时 `exportDeckTop` / `importDeckTop` 随局面落盘；
- `ai-determinize.ts` 在开启 `known_top_determinize` 时，把已知牌堆顶固定进采样世界，避免搜索层把它当未知。

`knownSuits(state, generalIndex)` 返回明牌里出现过的花色，供火攻与斩杀判断使用；没有明牌时返回空集，调用方退回概率估计。

## 9. 对手下回合预测

`enemyPlans(state, playerId)` 对每个存活敌人调用 `predictEnemyTurn`，按威胁从高到低排序。它只读公开信息：

- 手里估出的【杀】数、连弩/咆哮/额外出杀技能；
- 攻击范围是否能到己方主帅；
- 己方主帅明牌里的【闪】、防具（藤甲/八卦）；
- 酒、加伤技能、直伤技能、决斗/火攻；
- 判定区里的乐/兵粮对伤害的折减。

输出：

- `rawDamage`：不受延时影响时下一回合能造成的伤害；
- `damage`：按现有延时折算后的伤害；
- `skillDamage`：其中来自直伤技能与决斗/火攻的部分；
- `reachesCommander`：是否能威胁主帅；
- `actsThisRound`：本大回合是否还没行动；
- `threat`：综合威胁，供贴延时、集火、防守排序使用。

威胁的构成（`ai-memory.ts`）：

```text
threat = round((damage × 10 + 手牌数 × 1.5
             + (连弩或咆哮 ? 4 : 0)
             + (主帅 ? 3 : 0)
             + (本回合还没行动 ? 4 : 0)) × 10) / 10
```

`incomingDamage` 是所有敌人 `damage` 之和；`local-ai` 用它决定是否提前穿防具、留桃、放弃进攻。

`predictEnemyTurn` 以己方主帅为目标；判断己方边锋是否在下次行动前必死时另用 `doomedFlankInfo`（`ai-forecast.ts`）：按目标下次行动前的出手敌人聚合【杀】与下回合摸牌期望，目标明牌里的【闪】只统一扣一次，体力加己方已知【桃】/目标【酒】不足以承受时判为必死，供统率三军收边锋决策使用（见 [ai-play-scoring.md](ai-play-scoring.md) §5.1）。

## 10. 已知限制

- 权重是启发式，不是统计拟合；它改善方向，不保证每局都更准。
- 弃牌堆重洗后，`unseen` 以 1 为下限，牌池密度会偏保守。
- 暗置的武将牌、未登记的展示技能不会被读牌面；只可能被计入 `hiddenCount`。
- 不区分“哪个对手用了哪张牌”，只维护全局剩余牌池；这对剩余手牌的边际分布足够，但无法回答“这个对手刚才为什么弃闪”。
- 公开“没响应”证据只按回合与手牌数作废，不能识别“故意留牌”与“真没有”的细微差别。
- 弃牌阶段的“超量弃置”证据只保留 1 个回合、且断点续局不落盘：它描述的是「那个时刻手里不止一张」，再往后牌可能已经用掉。
- 花色推断只有黑/红两档，按 `KIND_BLACK_SHARE` 近似每类牌的花色构成；单花色技能（龙魂♣=闪这类只认某一种花色的）没有登记替代牌，避免把概率抬得过高。
- `willingness` 是“愿不愿意把替代牌当闪打”的主观折价，不是规则；它让甄姬/赵云回到「明显强于常人」而不是「必闪」。
- `confidence` 等于明牌比例，空手牌视为完全确定；没有把对手的历史出牌习惯纳入。
- 团队资源只按阵营合并，不建模“谁更可能救谁”的偏好；实际出牌时仍由 `lethal.ts` 的逐人概率与 AI 选择共同决定。

## 11. 验证

```bash
cd client
node scripts/run-engine-checks.mjs checks/engine/_checks-ai.ts
npm run check
```

`[手牌推断]` 段覆盖：明牌固定、明牌离手作废、弃牌堆压低密度、同一张牌只扣一次、转化牌按原牌名、超几何至少一张、技能留杀倾向、已弃置的闪压低剩余手牌期望、团队桃/无懈合并、已使用的桃压低全队期望、阵亡队友不计入、公开“没出闪/没出杀”折减证据、跨回合与摸牌后证据失效、己方手牌按明牌推断。

`[牌值与手牌概率模型]` 段覆盖：郭嘉留桃不留闪、甄姬留黑牌、普通武将无花色偏好、属性杀保留值、使用值低于保留值、最后一张桃的机会成本、同栏重复装备、火杀扣减剩余杀数、弃桃/弃无懈抬高估计与两个回合后失效、倾国让甄姬闪避估计显著更高、团队联合概率高于各自连乘。

`[留牌倾向：类型与技能]` 段覆盖：类型基线方向（菜刀/防御/回复/直伤/特殊）、基线区间比技能规则保守、端到端按 `generalId` 取武将（朱绩/界赵云/许劭/李典/界刘备/曹操）、每条技能规则的方向，以及空城的三种聚焦上下文（被掩护留无懈 / 自己挨打清手牌 / 无上下文中性）与 `focusMargin` 的正负语义。

平衡版（平衡版 40 名，2026-12-04 重排后 48 名）在同一段追加 15 条：雷击囤闪、明策留杀留装备、智迟不硬顶闪、矫诏不囤杀、鬼才桃高于闪且更留♥/♣（帮队友过乐/兵粮、让敌人判定失败）、界刘备（仁德留散牌但杀可现造）、顾雍慎行、强袭两条（留武器牌 / 不再吃菜刀加成）、4 条变体归一副本（界大乔国色与流离、界周瑜反间、界郭嘉遗计）、3 条「中性不落规则」（黄权、虞翻、界张辽）。变体技能由 `skillMatches` 的 `skillBaseId` 归一，基 id 规则自动命中 `_jie` / `_jing` 形态。

平衡拓展版（平衡拓展版 60 名）追加 15 条：说盟/良助/矢北/飞军/引兵/推锋/傲才+黩武/骁果/屯田/贞烈+秘计/拒战/醇醪 12 条新规则方向，外加丁奉（短兵）、荀攸（奇策）、蔡夫人（献州）3 条「既有规则在新名单里仍命中」。与流派基线反向的结论（王异、严颜压低闪）按「低于 `roleTendencyOf` 同维度值」断言，不和 1 比——防御型闪本来就在 1.1 上。

牌差类（乱斗·牌差类 68 名）追加 15 条：14 条新规则（侻失无懈废牌、饰非/赈赡/娴婉压低闪、界吕蒙克己压低杀、斩钉与娴婉压低杀、父荫压低闪、射却抬高杀、雄进压低散牌、修备/蒺藜/百出/直谏抬高散牌、契心抬高杀）各有方向断言，另加李丰「屯储/输粮只把牌转成粮、不改牌型意愿」的中性对照。本次实现唯一的反向条目是星董卓：从「他自己的弃牌阶段会弃光非基本牌」倒推「他的手牌里散牌本来就少」，属于估计先验而非出牌偏好。谋吕蒙的克己与界版口径不同，未落规则（存疑 11）。

`_repo/_deck-check.ts` 另外守住 `DECK_BLACK_RATIO` 与 `KIND_BLACK_SHARE` 与实体牌堆一致——改牌堆时基准过期会立刻打红。

`_archetypes-check.ts` 守住流派表覆盖全池（未登记即失败），缺口不会再静默存在。

批量回归：`npm run selfplay:bug -- --from=4400 --count=200` → 完成 200 / 卡死 0 / 异常 0 / 超时 0 / 崩溃 0，1 次拒绝是【分敌】响应未展示牌（见 `CHANGELOG.md` 的「问题修复台账」）；`--from=5400 --count=200`（牌差类 上线后）→ 完成 200 / 卡死 0 / 异常 0 / 超时 0 / 崩溃 0 / **拒绝 0**，胜方 warm 95 / cool 105（47.5% 对 52.5%，95%CI 40.7–54.4%），平均 239 步。

断点续局的记忆恢复由 `client/checks/engine/_resume-check.ts` 覆盖。

---

## 相关文档

- 子模型（留牌倾向）：[ai-keep-tendency.md](ai-keep-tendency.md)
- 消费方：[ai-play-scoring.md](ai-play-scoring.md)（风险/收益项）、[ai-decision-chain.md](ai-decision-chain.md)（信息边界）
- 数据来源：[data-position-score.md](data-position-score.md) 所依据的 `general-tags/generals-tags.xlsx`
