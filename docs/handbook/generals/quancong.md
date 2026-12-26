---
schema: 3
id: quancong
name: 界全琮
status: auto-draft
sourceHash: 16741d1ab5711dad9d98aae3496728ec040b793fbe148e803fa5d2d027f6a52a
---

# 界全琮（quancong）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界全琮（quancong）
- 定位：牌差 / 拆牌
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`16741d1ab571`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 邀名**：「邀名」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **使用时机 · 邀名**：「邀名」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **使用时机 · 赈赡**：「赈赡」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **转化优先级 · 赈赡**：「赈赡」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界全琮（quancong） | 3 / male / wu | `brawl` | 牌差 / 拆牌 | 邀名、赈赡 | auto-draft |

## 技能组与差异

### 邀名（quancong_yaoming）

- 界全琮（quancong） · `quancong_yaoming`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：每回合限一次，当你造成或受到伤害后，你可以选择一名角色，若其手牌数：大于等于你，你弃置其一张牌；小于等于你，其摸一张牌。然后本回合内，你发动【赈赡】无次数限制。
  - 引用：实现 4 处（`src/engine/game-actions/quancong-skills.ts`×2、`src/engine/game-actions/options.ts`×1、`src/engine/game-actions/respond-target-pick.ts`×1）；AI 3 处（`src/engine/ai-damage.ts`×1、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 12 处（`checks/engine/_checks-skills-25.ts`×8、`checks/engine/_checks-core.ts`×4）；登记：否
- 文本一致性：一致

### 赈赡（quancong_zhenshan）

- 界全琮（quancong） · `quancong_zhenshan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每回合限一次，当你需要使用或打出基本牌时，你可以与手牌数小于你的一名角色交换手牌，视为使用或打出之，然后可以发动一次【邀名】。
  - 引用：实现 2 处（`src/engine/game-actions/respond-batch.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-respond-helpers.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界全琮）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 邀名**（界全琮）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 邀名**（界全琮）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 邀名**（界全琮）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 赈赡**（界全琮）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 赈赡**（界全琮）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 赈赡**（界全琮）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界全琮（quancong）

- 定位：牌差 / 拆牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：补牌、任意基本牌
- 技能：邀名（`quancong_yaoming`）、赈赡（`quancong_zhenshan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=quancong
```
