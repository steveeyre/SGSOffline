---
schema: 3
id: lukang
name: 陆抗
status: auto-draft
sourceHash: edd9433e32c1005fdb9b1023ce703cb4eba83c871613d43650d2e0457f5c79ea
---

# 陆抗（lukang）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：陆抗（lukang）
- 定位：菜刀 / 加伤
- 合并形态数：1
- 审校优先级：8
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`edd9433e32c1`
- 同族其他技能组（技能组不同，不合并）：[闪陆抗（lukang_shan）](../generals/lukang_shan.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 恪守**：「恪守」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 恪守**：「恪守」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 陆抗（lukang） | 4 / male / wu | `brawl` | 菜刀 / 加伤 | 恪守、筑围 | auto-draft |

## 技能组与差异

### 恪守（lukang_keshou）

- 陆抗（lukang） · `lukang_keshou`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到/造成伤害时，你可以弃置两张颜色相同的手牌，令此伤害-1/+1。然后你进行一次判定，若结果为红色，你摸一张牌。
  - 引用：实现 6 处（`src/engine/game-actions/lukang-skills.ts`×3、`src/engine/game-actions/skill-asks.ts`×1、`src/engine/general-meta.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-engine-rules.ts`×1、`checks/engine/_checks-skills-2.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 筑围（lukang_zhuwei）

- 陆抗（lukang） · `lukang_zhuwei`（被动技（passive）；判定时（on_judge））
  - 权威描述：当你的判定牌生效后，若此牌为【杀】或伤害类锦囊牌，你可以获得之，然后你可以令当前回合角色本回合：出牌阶段内使用【杀】的次数上限+1、手牌上限+1。
  - 引用：实现 5 处（`src/engine/game-actions/skill-core.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-asks.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-41.ts`×2、`checks/engine/_skill-confirm-policy.ts`×1、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（陆抗）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 恪守**（陆抗）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 恪守**（陆抗）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 恪守**（陆抗）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 恪守**（陆抗）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 筑围**（陆抗）：判定前检查改判牌/花色；只为关键判定（乐/兵粮/闪电/八卦等）交牌。
- **结算 · 筑围**（陆抗）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 筑围**（陆抗）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 陆抗（lukang）

- 定位：菜刀 / 加伤
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：恪守（`lukang_keshou`）、筑围（`lukang_zhuwei`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lukang
```
