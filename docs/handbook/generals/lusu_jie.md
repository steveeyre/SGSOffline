---
schema: 3
id: lusu_jie
name: 界鲁肃
status: auto-draft
sourceHash: 31f796e3edbc8aa65dfd7071b8f97261e51866c9bd479d0cbc4f0638c92414b3
---

# 界鲁肃（lusu_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界鲁肃（lusu_jie）
- 定位：辅助 / 主动补牌
- 合并形态数：1
- 审校优先级：9（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`31f796e3edbc`
- 同族其他技能组（技能组不同，不合并）：[谋鲁肃（lusu_mou）](../generals/lusu_mou.md)、[SP鲁肃（lusu_sp）](../generals/lusu_sp.md)、[神鲁肃（lusu_shen）](../generals/lusu_shen.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 好施**：「好施」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **发动时机 · 缔盟**：「缔盟」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 缔盟**：「缔盟」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界鲁肃（lusu_jie） | 3 / male / wu | `brawl` | 辅助 / 主动补牌 | 好施、缔盟 | auto-draft |

## 技能组与差异

### 好施（lusu_haoshi）

- 界鲁肃（lusu_jie） · `lusu_jie_haoshi`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段，你可以多摸两张牌，然后若你的手牌数大于5，你将一半的手牌（向下取整）交给手牌最少的一名其他角色。然后直到你的下个回合开始，当你成为【杀】或普通锦囊牌的目标后，其可以交给你一张手牌。
  - 引用：实现 21 处（`src/engine/game-actions/respond-target-pick.ts`×5、`src/engine/general-meta.ts`×5、`src/engine/turn-phase-flow.ts`×4 等 9 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-1.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 缔盟（lusu_dimeng）

- 界鲁肃（lusu_jie） · `lusu_jie_dimeng`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择X不大于你的牌数的两名其他角色（X为这两名角色手牌数的差），令这两名角色交换手牌。若如此做，此阶段结束时，你弃置X张牌。
  - 引用：实现 11 处（`src/engine/game-actions/card-play-tail.ts`×6、`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/skill-use.ts`×2 等 4 个文件）；AI 11 处（`src/engine/local-ai-play-tail.ts`×10、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-1.ts`×1、`checks/engine/_variant-check.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界鲁肃）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 好施**（界鲁肃）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **时机 · 缔盟**（界鲁肃）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 缔盟**（界鲁肃）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 缔盟**（界鲁肃）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界鲁肃（lusu_jie）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：好施（`lusu_jie_haoshi`）、缔盟（`lusu_jie_dimeng`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lusu_jie
```
