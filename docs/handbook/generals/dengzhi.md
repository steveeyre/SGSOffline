---
schema: 3
id: dengzhi
name: 邓芝
status: auto-draft
sourceHash: 4fbe40ea4a13873a9b8daa67305406e0c800824a32bcfdfc15c2da1cc4cd63ed
---

# 邓芝（dengzhi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：邓芝（dengzhi）
- 定位：牌差 / 少弃牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`4fbe40ea4a13`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 修好**：「修好」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **补牌分配 · 修好**：「修好」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **给牌目标 · 素俭**：「素俭」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **代价取舍 · 素俭**：「素俭」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 邓芝（dengzhi） | 3 / male / shu | `brawl` | 牌差 / 少弃牌 | 修好、素俭 | auto-draft |

## 技能组与差异

### 修好（dengzhi_xiuhao）

- 邓芝（dengzhi） · `dengzhi_xiuhao`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：每回合限一次，当你对其他角色造成伤害时，或受到其他角色造成的伤害时，你可以防止此伤害，然后伤害来源摸两张牌。
  - 引用：实现 5 处（`src/engine/game-actions/dengzhi-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-asks.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-skills-25.ts`×8、`checks/engine/_checks-core.ts`×1、`checks/engine/_skill-confirm-policy.ts`×1）；登记：否
- 文本一致性：一致

### 素俭（dengzhi_sujian）

- 邓芝（dengzhi） · `dengzhi_sujian`（锁定技（locked）；弃牌阶段（on_discard））
  - 权威描述：锁定技，弃牌阶段，你改为选择不为本回合获得的所有手牌并选择一项：1.将选择的牌分配给其他角色；2.弃置选择的牌，然后弃置一名其他角色至多等量张牌。
  - 引用：实现 3 处（`src/engine/turn-discard-phase.ts`×2、`src/engine/game-actions/respond-batch.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skill-text.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（邓芝）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 修好**（邓芝）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 修好**（邓芝）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **边界 · 修好**（邓芝）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **机制 · 素俭**（邓芝）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 素俭**（邓芝）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 邓芝（dengzhi）

- 定位：牌差 / 少弃牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：修好（`dengzhi_xiuhao`）、素俭（`dengzhi_sujian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dengzhi
```
