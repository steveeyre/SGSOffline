---
schema: 3
id: liushan_jie
name: 界刘禅
status: auto-draft
sourceHash: 77032d1657c920bca90008dbd27a0f0e91b542e954e7ac916c39362fef2a5dfe
---

# 界刘禅（liushan_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界刘禅（liushan_jie）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：15（变体（界）；主公技模式差异）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`77032d1657c9`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：界刘禅 的子流派是「特殊辅助」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **代价取舍 · 享乐**：「享乐」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **代价取舍 · 放权**：「放权」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界刘禅（liushan_jie） | 3 / male / shu | `brawl` | 辅助 / 特殊辅助 | 享乐、放权、若愚 | auto-draft |

## 技能组与差异

### 享乐（liushan_xiangle）

- 界刘禅（liushan_jie） · `liushan_jie_xiangle`（锁定技（locked）；on_used_as_target）
  - 权威描述：锁定技，当你成为一名角色使用【杀】的目标后，该角色选择一项：1.弃置一张基本牌；2.令此【杀】对你无效。
  - 引用：实现 1 处（`src/engine/game-actions/card-play.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 放权（liushan_fangquan）

- 界刘禅（liushan_jie） · `liushan_jie_fangquan`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：出牌阶段开始前，你可以跳过出牌阶段，令你本回合的手牌上限等于体力上限。若如此做，本回合结束时，你可以弃置一张手牌，令一名其他角色执行一个额外的回合。
  - 引用：实现 6 处（`src/engine/game-actions/respond-target-pick.ts`×3、`src/engine/turn-end-phase.ts`×2、`src/engine/turn-action-phase.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 若愚（liushan_ruoyu）

- 界刘禅（liushan_jie） · `liushan_jie_ruoyu`（awakened；回合开始时（on_turn_start）；主公技）
  - 权威描述：主公技，觉醒技，准备阶段，若你是体力值最小的角色，你加1点体力上限并回复1点体力，然后获得技能“激将”。
  - 引用：实现 2 处（`src/engine/game-actions/lord-more-skills.ts`×1、`src/engine/turn-start-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-state.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界刘禅）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **机制 · 享乐**（界刘禅）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 享乐**（界刘禅）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **边界 · 享乐**（界刘禅）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 放权**（界刘禅）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **代价 · 放权**（界刘禅）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 放权**（界刘禅）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **时机 · 若愚**（界刘禅）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **回复 · 若愚**（界刘禅）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **模式 · 若愚**（界刘禅）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 通用逻辑

- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界刘禅（liushan_jie）

- 定位：辅助 / 特殊辅助
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：防御/肉盾
- 技能：享乐（`liushan_jie_xiangle`）、放权（`liushan_jie_fangquan`）、若愚（`liushan_jie_ruoyu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liushan_jie
```
