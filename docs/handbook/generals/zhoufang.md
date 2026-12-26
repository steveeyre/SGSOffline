---
schema: 3
id: zhoufang
name: 周鲂
status: auto-draft
sourceHash: f5c713bc13df6ee97438767e2779bf25ec0517e035d4411b54aaeed8ae0db346
---

# 周鲂（zhoufang）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：周鲂（zhoufang）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`f5c713bc13df`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 断发**：「断发」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 断发**：「断发」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **代价取舍 · 诱敌**：「诱敌」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 诱敌**：「诱敌」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 周鲂（zhoufang） | 3 / male / wu | `brawl` | 牌差 / 多摸牌 | 断发、诱敌 | auto-draft |

## 技能组与差异

### 断发（zhoufang_duanfa）

- 周鲂（zhoufang） · `zhoufang_duanfa`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以弃置任意张黑色牌，然后摸等量的牌（本阶段以此法弃置的牌的总数至多为你的体力上限）。
  - 引用：实现 2 处（`src/engine/game-actions/card-play-tail.ts`×1、`src/engine/game-actions/skill-use.ts`×1）；AI 4 处（`src/engine/local-ai-play-candidates.ts`×3、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-ai.ts`×2、`checks/engine/_checks-skills-4.ts`×1）；登记：否
- 文本一致性：一致

### 诱敌（zhoufang_youdi）

- 周鲂（zhoufang） · `zhoufang_youdi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以令一名其他角色弃置你的一张手牌，若此牌不为【杀】，你获得其一张牌；若为黑色牌，你摸一张牌。
  - 引用：实现 5 处（`src/engine/turn-end-phase.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-1b.ts`×3、`checks/engine/_checks-spec-optional-39.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（周鲂）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 断发**（周鲂）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 断发**（周鲂）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 断发**（周鲂）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 诱敌**（周鲂）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 诱敌**（周鲂）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 诱敌**（周鲂）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 周鲂（zhoufang）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：无
- 副标签：牌差/需牌、额外摸牌
- 技能：断发（`zhoufang_duanfa`）、诱敌（`zhoufang_youdi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhoufang
```
