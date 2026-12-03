# 对手手牌与牌池推断模型

规则 AI 不能读取暗牌和牌堆顺序，只能根据公开信息估计“对面手里可能有什么”。这条链路由三个模块组成：

- `client/src/engine/ai-memory.ts`：明牌记忆、剩余牌池、单人手牌分布、团队资源、对手下回合预测。
- `client/src/engine/hand-tendency.ts`：留牌倾向乘子。
- `client/src/engine/public-events.ts`：公开的“没有响应”证据。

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
| 主要定位 | 判断这名武将靠什么赢，决定它更可能留哪一类牌（菜刀留杀、回复留桃、控制留结构牌等） |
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
```

- `unseen`：尚未被看到的实体牌数。
- `left(kind)`：某类关键牌还剩几张。
- `rate(kind)`：一张未知牌属于某类的概率。
- `seenCount` / `hiddenCount`：已见牌数与隐藏牌数。
- `played(kind)`：弃牌堆里已使用/已弃置的关键牌数量，只用于复盘和调试。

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

计算方式：

```text
unknown = size - known.length
coreLeft = Σ_{core} left(kind)
otherLeft = max(0, unseen - coreLeft)
totalWeighted = max(1, Σ_{core} left(kind) × tendency[kind] + otherLeft × tendency.other)

rate(kind) = min(0.95, left(kind) × tendency[kind] / totalWeighted)
expected(kind) = known(kind) + unknown × rate(kind) × evidence(kind)
```

至少一张不再用独立同分布，而是无放回超几何近似（`atLeastOneChance`）：

```text
deckSize = max(unknown + 1, round(totalWeighted))
count = min(round(left(kind) × tendency[kind]), deckSize - 1)
P(至少一张) = atLeastOneChance(unknown, count, deckSize) × evidence(kind)
```

其中 `evidence(kind)` 是第 5 节的公开“没响应”折减。非核心牌归入 `other`，避免把四类核心牌的概率抬到 100%。

## 5. 公开的“没有响应”

`public-events.ts` 记录一次公开的“某人没有出闪/没有出杀/没有救桃/没有打无懈”。这类信息只能降低概率，不能证明手里一定没有。

- `noteDecline(state, generalIndex, kind, weight)`：引擎在公开的放弃分支调用，`weight` 为 0..1，越大越像“确实没有”。
- `declineOf(state, generalIndex, kind)`：读取该角色当前回合的证据。
- 证据只在该回合内有效；记录后该角色手牌变多（又摸过牌），证据自动作废。
- 同一回合内多次同款放弃，取“最像真没有”的一次。
- `guessHand` 只对 `dodge` / `slash` / `peach` / `negate` 四类应用证据；折减因子为 `1 - weight`。

调用点按“公开响应结果”分布：闪避窗口、借刀/决斗的出杀窗口、求桃窗口、无懈窗口。新增响应窗口时，如果“放弃”对所有玩家可见，就应在该分支调用 `noteDecline`，否则 AI 会继续按牌池先验高估对手。

## 6. 团队共享资源

桃和无懈不是个人资源：一名角色濒死时任何存活队友都能出桃救；锦囊结算时任何队友都能出无懈。只按单人手牌判断会系统性低估。

`teamResource(state, playerId, kind)` 合并**对手阵营**全队的 `guessHand`（调用方是 AI，`playerId` 属于己方；函数内部取 `g.faction !== 己方阵营`）：

- `members`：参与统计的存活对手数
- `known`：全队明牌里的张数
- `expected`：全队未知手牌的期望张数
- `atLeastOne`：全队至少一张的概率，按 `1 - Π(1 - p_i)` 合并
- `hands`：全队手牌总数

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

`handTendencyOf(general)` 按技能 id 返回杀/闪/桃/无懈/其他的乘子，默认 1。权重只作用于未知手牌，不改变明牌。多条规则同时命中时相乘，最后统一 clamp 到 `TENDENCY_CLAMP`（0.75–1.6）。

规则按“机制方向”登记，不按武将整体强度登记：

| 方向 | 判定条件 | 乘子方向 |
| --- | --- | --- |
| 菜刀/多刀 | 依赖【杀】作为主要输出，或能额外出杀 | 杀 ↑，闪 ↓ |
| 闪可转化 | 闪能被转化成杀/其他资源，或闪能触发防御技 | 闪 ↑，桃 ↑ |
| 卖血/受击收益 | 受伤后摸牌、反击、加伤 | 闪 ↑，桃 ↑ |
| 治疗核心 | 技能直接回血或把红牌当桃 | 桃 ↑ |
| 装备流 | 装备进出能触发摸牌/拆牌 | 其他 ↑ |
| 锦囊流 | 锦囊密度决定回合上限，或需要无懈保护空手 | 无懈 ↑，其他 ↑ |
| 黑牌/花色流 | 黑牌或特定花色能转化/改判 | 闪 ↑，其他 ↑ |
| 制衡/换牌 | 散牌也能换成资源 | 其他 ↑ |
| 苦肉/自损 | 主动失去体力换收益，桃的边际价值更高 | 桃 ↑ |

从 xlsx 映射到规则时：

1. 先看「主要定位」和「需牌情况」；出现「需【杀】」优先映射到菜刀方向，出现「需【锦囊】」映射到锦囊方向。
2. 再看「其他标签」；「卖血」映射到卖血方向，「给牌/补牌」通常不改变自己的留牌结构，除非技能要求保留特定牌。
3. 十维里的 `A`（回合内收益）高，说明手牌更容易被转换成资源，可适度提高 `other`；`S`（生存）低说明它更需要留闪桃自保；`Q` 高表示更独立，留牌可更偏向自己的核心牌。
4. 只登记“会让留牌结构偏离牌池密度”的机制；不要因为武将总分高就整体加权重。
5. 花色偏好（急救红牌、倾国黑牌等）在 `ai-synergy.ts` 的 `suitAffinity` 里，留牌规则不要重复计同一收益。

新增武将的检查清单：

- 在 xlsx 补齐「主要定位 / 需牌情况 / 其他标签」；
- 判断是否需要 `hand-tendency.ts` 新规则；
- 如果技能让某张牌本身更值钱（而不是留牌结构变化），加到 `ai-keep.ts` 的 `skillKeepDelta`；
- 如果技能改变受伤收益，加到 `ai-damage.ts` 的 `damageTriggerValue`；
- 最后补 `[记忆]` 或对应技能检查。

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

## 10. 已知限制

- 权重是启发式，不是统计拟合；它改善方向，不保证每局都更准。
- 弃牌堆重洗后，`unseen` 以 1 为下限，牌池密度会偏保守。
- 暗置的武将牌、未登记的展示技能不会被读牌面；只可能被计入 `hiddenCount`。
- 不区分“哪个对手用了哪张牌”，只维护全局剩余牌池；这对剩余手牌的边际分布足够，但无法回答“这个对手刚才为什么弃闪”。
- 公开“没响应”证据只按回合与手牌数作废，不能识别“故意留牌”与“真没有”的细微差别。
- `confidence` 等于明牌比例，空手牌视为完全确定；没有把对手的历史出牌习惯纳入。
- 团队资源只按阵营合并，不建模“谁更可能救谁”的偏好；实际出牌时仍由 `lethal.ts` 的逐人概率与 AI 选择共同决定。

## 11. 验证

```bash
cd client
node scripts/run-engine-checks.mjs checks/engine/_checks-ai.ts
npm run check
```

`[记忆]` 段覆盖：明牌固定、明牌离手作废、弃牌堆压低密度、同一张牌只扣一次、转化牌按原牌名、超几何至少一张、技能留杀倾向、已弃置的闪压低剩余手牌期望、团队桃/无懈合并、已使用的桃压低全队期望、阵亡队友不计入、公开“没出闪/没出杀”折减证据、跨回合与摸牌后证据失效、己方手牌按明牌推断。

断点续局的记忆恢复由 `client/checks/engine/_resume-check.ts` 覆盖。
