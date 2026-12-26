---
schema: 3
id: donghe
name: 董和
status: auto-draft
sourceHash: ba1d75448e8b637241cb71d4e3254091788122b4cbc5d0390c21cde05bd2058f
---

# 董和（donghe）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：董和（donghe）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`ba1d75448e8b`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 抑盈**：「抑盈」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **给牌目标 · 抚恤**：「抚恤」的给牌/分配目标：给谁、给什么、自己至少留几张？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 董和（donghe） | 4 / male / shu | `brawl` | 辅助 / 条件补牌 | 抑盈、抚恤 | auto-draft |

## 技能组与差异

### 抑盈（donghe_yiying）

- 董和（donghe） · `donghe_yiying`（锁定技（locked）；摸牌阶段（on_draw_cards））
  - 权威描述：锁定技，当其他角色于摸牌阶段外获得不少于三张牌后，你选择一项：1.令其本回合每使用一张牌时须弃置一张手牌，否则此牌无效；2.令其将手牌数调整至体力上限
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-hand-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-brawl-hand.ts`×4、`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-guojia-sp.ts`×1）；登记：否
- 文本一致性：一致

### 抚恤（donghe_fuxu）

- 董和（donghe） · `donghe_fuxu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：一名角色的回合结束时，若其未于摸牌阶段外获得牌，你可以与其各摸两张牌；然后你可以交给其一张牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-hand-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-brawl-hand.ts`×6、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（董和）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **机制 · 抑盈**（董和）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 抑盈**（董和）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **边界 · 抑盈**（董和）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 抚恤**（董和）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 董和（donghe）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：抑盈（`donghe_yiying`）、抚恤（`donghe_fuxu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=donghe
```
