---
schema: 3
id: lvbu
name: 吕布 / 界吕布 / 吕布-竞
status: auto-draft
sourceHash: e977e603b4f99181fa5e97746bea4fd0ebe67d21eb8d9b18e4367caf4f6a821e
---

# 吕布 / 界吕布 / 吕布-竞（lvbu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：吕布（lvbu）、界吕布（lvbu_jie）、吕布-竞（lvbu_jing）
- 定位：菜刀 / 强中；菜刀 / 多刀
- 合并形态数：3
- 审校优先级：9（变体（界）；变体（竞））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`e977e603b4f9`
- 同族其他技能组（技能组不同，不合并）：[谋吕布（lvbu_mou）](../generals/lvbu_mou.md)、[神吕布（lvbu_shen）](../generals/lvbu_shen.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/lvbu.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 吕布（lvbu） | 4 / male / qun | `classic2013` | 菜刀 / 强中 | 无双 | auto-draft |
| 界吕布（lvbu_jie） | 5 / male / qun | `brawl` | 菜刀 / 强中 | 无双、利驭 | auto-draft |
| 吕布-竞（lvbu_jing） | 4 / male / qun | `balance`、`balance_ext`、`brawl` | 菜刀 / 多刀 | 无双、战神、虓雄 | auto-draft |

## 技能组与差异

### 无双（lvbu_wushuang）

- 吕布-竞（lvbu_jing） · `lvbu_jing_wushuang`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，①当你使用【杀】指定一名角色为目标后，其需连续使用两张【闪】才能抵消；②当你使用【决斗】指定其他角色为目标后，或成为其他角色使用【决斗】的目标后，其每次响应需连续打出两张【杀】。
  - 引用：实现 3 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/lvbu-shen-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 10 处（`src/engine/ai-synergy.ts`×2、`src/engine/local-ai-play-candidates.ts`×2、`src/engine/local-ai.ts`×2 等 7 个文件）；检查 9 处（`checks/engine/_checks-lvbu-shen.ts`×6、`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-skills-1.ts`×1）；登记：否
- 吕布（lvbu）、界吕布（lvbu_jie） · `lvbu_wushuang`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你使用【杀】时目标需打出两张【闪】才能抵消；你使用/成为【决斗】目标时，对方每次需打出两张【杀】。
  - 引用：实现 3 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/lvbu-shen-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 10 处（`src/engine/ai-synergy.ts`×2、`src/engine/local-ai-play-candidates.ts`×2、`src/engine/local-ai.ts`×2 等 7 个文件）；检查 8 处（`checks/engine/_checks-lvbu-shen.ts`×6、`checks/engine/_checks-skills-1.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

### 利驭（lvbu_liyu）

- 界吕布（lvbu_jie） · `lvbu_jie_liyu`（被动技（passive）；on_damage_dealt）
  - 权威描述：当你使用【杀】对其他角色造成伤害后，你可以获得其区域里的一张牌，若你获得的牌不为装备牌，则其摸一张牌，否则视为你对其指定的另一名其他角色使用一张【决斗】。
  - 引用：实现 4 处（`src/engine/game-actions/lvbu-jie-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-asks.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-core.ts`×3、`checks/engine/_checks-spec-optional-34.ts`×2、`checks/engine/_checks-skills-2.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 战神（lvbu_zhanshen）

- 吕布-竞（lvbu_jing） · `lvbu_jing_zhanshen`（主动技（active）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你选择一项未获得的效果获得直到本局结束：1.摸牌阶段，你多摸一张牌；2.你使用【杀】造成的伤害+1；3.你使用【杀】可以额外选择一个目标。
  - 引用：实现 7 处（`src/engine/turn-start-phase.ts`×2、`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/skill-asks.ts`×1 等 6 个文件）；AI 3 处（`src/engine/ai-skill-option.ts`×1、`src/engine/ai-taunt.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-zero-assert.ts`×2、`checks/engine/_checks-skills-2.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 虓雄（lvbu_xiaoxiong）

- 吕布-竞（lvbu_jing） · `lvbu_jing_xiaoxiong`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：边锋技，当你的身份为边锋时，“战神”增加第四个效果：出牌阶段，你可以多使用一张【杀】。
  - 引用：实现 1 处（`src/engine/turn-start-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 无双：杀需两张闪、决斗需两张杀；优先对有闪但手牌少的脆皮/核心出杀，或对缺杀敌人用决斗，伪强命在目标手牌少时最有效。
- 利驭：杀造成伤害后，你可拿其区域一张牌——拿装备则视为对其指定的另一名角色使用决斗（配合无双强度高）；拿非装备则其摸1（净牌差为0但可拆其桃/闪/无懈并查看手牌）。
- 利驭选择：优先拿关键装备（武器/防具/+1马）触发无双决斗打敌方核心，尤其拿防具/攻击距离后能压血；对方有装备且决斗可被无懈时，先逼无懈或选无懈少的敌人；拿手牌只在需要拆关键牌或对方无装备时用。
- 利驭风险：决斗可能反伤自己/打错队友，释放前算清双方杀数与卖血收益；击杀目标后不触发利驭。
- 战神：准备阶段三选一——摸牌阶段多摸1（缺牌/长局稳）、杀伤害+1（有强命/酒杀/多刀时爆发）、杀额外选一个目标（多人集火/方天画戟）；根据手牌和身份选，缺杀时优先摸牌，爆发回合选伤害+1。
- 形态差异：吕布-竞还有虓雄边锋技，边锋身份下战神多第4项（出牌阶段多出一杀）；5血身板适合作肉盾，但摸牌白怕断杀，留杀/武器/距离。
- 先杀后锦囊：先用杀触发利驭拿关键牌/压血，再用决斗/南蛮等扩大输出；不要先交决斗让敌人把杀耗掉。
- 5血身板可卖一次血换节奏，但不要把闪桃全打光，利驭拿到闪/桃先补自己防御。

来源：[界限突破武将：吕布攻略文（三国杀OL官网）](https://www.sanguosha.com/news/20161101_1451_0119)、[界吕布玩法解析（九游）](https://www.9game.cn/sgs/12102899.html)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（吕布、界吕布、吕布-竞）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 无双**（吕布、界吕布、吕布-竞）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **复用 · 无双**（吕布）：与 界吕布 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **复用 · 无双**（界吕布）：与 吕布 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 利驭**（界吕布）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 利驭**（界吕布）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 战神**（吕布-竞）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 虓雄**（吕布-竞）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。

## 形态详情

### 吕布（lvbu）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / qun
- 将池：`classic2013`
- 变体关系：无
- 技能：无双（`lvbu_wushuang`）

### 界吕布（lvbu_jie）

- 定位：菜刀 / 强中
- 体力/性别/势力：5 / male / qun
- 将池：`brawl`
- 变体关系：界（基武将：吕布（lvbu））
- 技能：无双（`lvbu_wushuang`）、利驭（`lvbu_jie_liyu`）

### 吕布-竞（lvbu_jing）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / qun
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：竞（基武将：吕布（lvbu））
- 技能：无双（`lvbu_jing_wushuang`）、战神（`lvbu_jing_zhanshen`）、虓雄（`lvbu_jing_xiaoxiong`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lvbu
```
