---
schema: 3
id: ruanyu
name: 阮瑀
status: auto-draft
sourceHash: a2c4d4e8bf94bce4f73a9fdda8d3324b808d19035637f8b607eb0e0537524ba8
---

# 阮瑀（ruanyu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：阮瑀（ruanyu）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`a2c4d4e8bf94`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 兴作**：「兴作」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 兴作**：「兴作」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **使用时机 · 妙弦**：「妙弦」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **发动时机 · 妙弦**：「妙弦」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 阮瑀（ruanyu） | 3 / male / wei | `brawl` | 辅助 / 条件补牌 | 兴作、妙弦 | auto-draft |

## 技能组与差异

### 兴作（ruanyu_xingzuo）

- 阮瑀（ruanyu） · `ruanyu_xingzuo`（主动技（active）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以观看牌堆底的三张牌并用若干张手牌替换其中等量的牌，然后本回合的结束阶段，你可以令一名有手牌的角色用所有手牌替换牌堆底的三张牌。若其替换前手牌数大于3，你失去1点体力。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/ruanyu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-ruanyu.ts`×8）；登记：否
- 文本一致性：一致

### 妙弦（ruanyu_miaoxian）

- 阮瑀（ruanyu） · `ruanyu_miaoxian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：锁定技，①当你使用最后一张红色手牌时，你摸一张牌；②每回合限一次，你可以将你的最后一张黑色手牌当任意一种普通锦囊牌使用。
  - 引用：实现 6 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/ruanyu-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×3、`src/engine/ai-respond-branches.ts`×1、`src/engine/local-ai.ts`×1）；检查 15 处（`checks/engine/_checks-ruanyu.ts`×10、`checks/engine/_checks-skills-31.ts`×4、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（阮瑀）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 兴作**（阮瑀）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 兴作**（阮瑀）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **时机 · 妙弦**（阮瑀）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 妙弦**（阮瑀）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 妙弦**（阮瑀）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 阮瑀（ruanyu）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：兴作（`ruanyu_xingzuo`）、妙弦（`ruanyu_miaoxian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=ruanyu
```
