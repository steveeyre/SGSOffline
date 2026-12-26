---
schema: 3
id: machao_sp
name: SP马超
status: auto-draft
sourceHash: 4922520a2459f14f71fa6828e090bc750cd4d78a4b2a961e0985ce6367385260
---

# SP马超（machao_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP马超（machao_sp）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：15（变体（SP）；无检查引用：追击；无检查引用：誓仇）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`4922520a2459`
- 同族其他技能组（技能组不同，不合并）：[马超 / 界马超 / 谋马超（machao）](../generals/machao&machao_jie&machao_mou.md)、[闪马超（machao_shan）](../generals/machao_shan.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 追击**：「追击」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **代价取舍 · 追击**：「追击」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 誓仇**：「誓仇」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP马超（machao_sp） | 4 / male / qun | `brawl` | 菜刀 / 多刀 | 追击、誓仇 | auto-draft |

## 技能组与差异

### 追击（machao_sp_zhuiji）

- SP马超（machao_sp） · `machao_sp_zhuiji`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你计算与体力值小于等于你的其他角色的距离视为1；你使用【杀】指定目标后，弃置目标角色所有与之花色相同的牌。
  - 引用：实现 4 处（`src/engine/game-actions/responses/slash.ts`×1、`src/engine/game-actions/zhanghe-xing-skills.ts`×1、`src/engine/game-state.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 誓仇（machao_sp_shicou）

- SP马超（machao_sp） · `machao_sp_shicou`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你使用【杀】可多选择X名角色为目标（X为你已损失的体力值）。你使用【杀】结算后，若其造成了至少X点伤害，你摸一张牌。
  - 引用：实现 4 处（`src/engine/game-actions/zhanghe-xing-skills.ts`×2、`src/engine/game-actions/card-play.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP马超）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 追击**（SP马超）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 追击**（SP马超）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 追击**（SP马超）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 追击**（SP马超）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 追击**（SP马超）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 誓仇**（SP马超）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP马超（machao_sp）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：SP（基武将：马超（machao））
- 技能：追击（`machao_sp_zhuiji`）、誓仇（`machao_sp_shicou`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=machao_sp
```
