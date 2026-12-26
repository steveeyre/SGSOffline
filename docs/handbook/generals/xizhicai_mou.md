---
schema: 3
id: xizhicai_mou
name: 谋戏志才
status: auto-draft
sourceHash: 3499c0bef14367128a46ea09d57fc3124680787a4a6df7378f19056d91faf88d
---

# 谋戏志才（xizhicai_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋戏志才（xizhicai_mou）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：11（变体（谋））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`3499c0bef143`
- 同族其他技能组（技能组不同，不合并）：[戏志才（xizhicai）](../generals/xizhicai.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 薪传**：「薪传」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 薪传**：「薪传」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **卖血安全线 · 金烬**：「金烬」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **转化优先级 · 金烬**：「金烬」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋戏志才（xizhicai_mou） | 3 / male / wei | `brawl` | 辅助 / 条件补牌 | 薪传、金烬 | auto-draft |

## 技能组与差异

### 薪传（xizhicai_mou_xinchuan）

- 谋戏志才（xizhicai_mou） · `xizhicai_mou_xinchuan`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当你使用的锦囊牌置入弃牌堆后，你可以令一名角色依次摸X张牌并依次弃置X张牌（X为本回合弃牌堆缺失的花色数），若其手牌数变为体力值，其下家继续执行剩余流程。
  - 引用：实现 6 处（`src/engine/game-actions/skill-core.ts`×3、`src/engine/game-actions/skill-asks-branches.ts`×2、`src/engine/activation-preselect.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_legal-check.ts`×1）；登记：否
- 文本一致性：一致

### 金烬（xizhicai_mou_jinjin）

- 谋戏志才（xizhicai_mou） · `xizhicai_mou_jinjin`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以移出本回合弃牌堆中任意张不同花色的牌并失去本技能，视为使用一张普通锦囊牌，然后你下次受到伤害的回合结束时令一名角色获得移出牌和本技能。
  - 引用：实现 12 处（`src/engine/game-actions/skill-asks-branches.ts`×9、`src/engine/game-actions/skill-resolve.ts`×3）；AI 4 处（`src/engine/local-ai-play-candidates.ts`×3、`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-skills-4.ts`×6、`checks/engine/_checks-ai-legality.ts`×2、`checks/engine/_legal-check.ts`×2）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋戏志才）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **风险**（谋戏志才）：卖血标签：确认这一下不会直接进入对手斩杀线；有桃/救兵时再考虑吃伤害换收益。
- **时机 · 薪传**（谋戏志才）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 薪传**（谋戏志才）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 薪传**（谋戏志才）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 金烬**（谋戏志才）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 金烬**（谋戏志才）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 金烬**（谋戏志才）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋戏志才（xizhicai_mou）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：谋（基武将：戏志才（xizhicai））
- 副标签：卖血、牌差/拆牌
- 技能：薪传（`xizhicai_mou_xinchuan`）、金烬（`xizhicai_mou_jinjin`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xizhicai_mou
```
