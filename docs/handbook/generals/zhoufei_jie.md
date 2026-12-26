---
schema: 3
id: zhoufei_jie
name: 界周妃
status: auto-draft
sourceHash: 22bf03faed5119652692172c073f61a2d84cabcf877b3f4e68d0bb1bc0c54067
---

# 界周妃（zhoufei_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界周妃（zhoufei_jie）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：7（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`22bf03faed51`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 良姻**：「良姻」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 良姻**：「良姻」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **卖血安全线 · 箜声**：「箜声」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界周妃（zhoufei_jie） | 3 / female / wu | `brawl` | 辅助 / 条件补牌 | 良姻、箜声 | auto-draft |

## 技能组与差异

### 良姻（zhoufei_liangyin）

- 界周妃（zhoufei_jie） · `zhoufei_liangyin`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：①当有牌移出游戏时，你可以令一名手牌数大于你的其他角色摸一张牌；②当有游戏外的牌进入角色的手牌区时，你可以令一名手牌数小于你的其他角色弃置一张牌。
  - 引用：实现 5 处（`src/engine/general-meta.ts`×3、`src/engine/game-actions/skill-core.ts`×1、`src/engine/turn-manager.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：一致

### 箜声（zhoufei_kongsheng）

- 界周妃（zhoufei_jie） · `zhoufei_kongsheng`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段、当你失去或回复体力时，你可以将当前回合角色的若干张牌扣置于其武将牌上。若如此做，该角色的结束阶段，你可以使用其中一张牌，然后其获得其余的牌。
  - 引用：实现 13 处（`src/engine/game-actions/zhoufei-kongsheng.ts`×6、`src/engine/turn-start-phase.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 7 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-zero-assert.ts`×5）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界周妃）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 良姻**（界周妃）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 良姻**（界周妃）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 箜声**（界周妃）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **回复 · 箜声**（界周妃）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界周妃（zhoufei_jie）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：良姻（`zhoufei_liangyin`）、箜声（`zhoufei_kongsheng`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhoufei_jie
```
