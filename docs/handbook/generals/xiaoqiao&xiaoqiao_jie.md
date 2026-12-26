---
schema: 3
id: xiaoqiao
name: 小乔 / 界小乔
status: auto-draft
sourceHash: 42b6b029bfac7c2917042a6171f77ba38d1fa5e8d5f13b0c5e8ffafead29b72e
---

# 小乔 / 界小乔（xiaoqiao）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：小乔（xiaoqiao）、界小乔（xiaoqiao_jie）
- 定位：辅助 / 受伤补牌
- 合并形态数：2
- 审校优先级：11（变体（界）；长文本技能：天香）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`42b6b029bfac`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「天香、红颜」上的文本/数值不同（涉及 界小乔、小乔）：哪些操作可共用、哪些必须按形态分开？
- [ ] **卖血安全线 · 天香**：「天香」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 天香**：「天香」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **转化优先级 · 红颜**：「红颜」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 小乔（xiaoqiao） | 3 / female / wu | `classic2013`、`balance`、`balance_ext` | 辅助 / 受伤补牌 | 天香、红颜 | auto-draft |
| 界小乔（xiaoqiao_jie） | 3 / female / wu | `brawl` | 辅助 / 受伤补牌 | 天香、红颜 | auto-draft |

## 技能组与差异

### 天香（xiaoqiao_tianxiang）

- 界小乔（xiaoqiao_jie） · `xiaoqiao_jie_tianxiang`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害时，你可以弃置一张♥牌，防止此伤害并选择一名其他角色，若如此做，你选择一项：1.令其受到伤害来源对其造成的1点伤害，然后其摸X张牌（X为其已损失的体力值，且至多为5）；2.令其失去1点体力，然后其获得你弃置的牌。
  - 引用：实现 21 处（`src/engine/game-actions/xiaoqiao-skills.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×3、`src/engine/game-actions/respond-common.ts`×2 等 12 个文件）；AI 2 处（`src/engine/ai-respond-branches.ts`×1、`src/engine/local-ai.ts`×1）；检查 12 处（`checks/engine/_checks-ai.ts`×4、`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-skills-4b.ts`×2 等 6 个文件）；登记：否
- 小乔（xiaoqiao） · `xiaoqiao_tianxiang`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害时，你可以弃置一张♥手牌并选择一名其他角色。若如此做，你将此伤害转移给该角色，然后其摸X张牌（X为该角色已损失的体力值）。
  - 引用：实现 9 处（`src/engine/game-actions/xiaoqiao-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-common.ts`×1 等 8 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-ai.ts`×4、`checks/engine/_checks-core.ts`×1、`checks/engine/_checks-engine-rules.ts`×1 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 红颜（xiaoqiao_hongyan）

- 小乔（xiaoqiao） · `xiaoqiao_hongyan`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你的♠牌视为♥牌。
  - 引用：实现 5 处（`src/engine/hand-tendency.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/base.ts`×1 等 4 个文件）；AI 3 处（`src/engine/ai-synergy.ts`×2、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-4.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界小乔（xiaoqiao_jie） · `xiaoqiao_jie_hongyan`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你的♠牌视为♥牌。游戏开始时，你选择获得其他男性角色的一个含颜色或花色的技能。
  - 引用：实现 9 处（`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/setup.ts`×2、`src/engine/hand-tendency.ts`×2 等 6 个文件）；AI 3 处（`src/engine/ai-synergy.ts`×2、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-4b.ts`×2、`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-skills-4.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（小乔、界小乔）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 天香**（小乔、界小乔）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 天香**（小乔、界小乔）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · 红颜**（小乔、界小乔）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 红颜**（小乔、界小乔）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **代价 · 天香**（界小乔）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **边界 · 天香**（界小乔）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **留牌 · 红颜**（界小乔）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 小乔（xiaoqiao）

- 定位：辅助 / 受伤补牌
- 体力/性别/势力：3 / female / wu
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：天香（`xiaoqiao_tianxiang`）、红颜（`xiaoqiao_hongyan`）

### 界小乔（xiaoqiao_jie）

- 定位：辅助 / 受伤补牌
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：界（基武将：小乔（xiaoqiao））
- 技能：天香（`xiaoqiao_jie_tianxiang`）、红颜（`xiaoqiao_jie_hongyan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xiaoqiao
```
