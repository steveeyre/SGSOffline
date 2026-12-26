---
schema: 3
id: jianggan_mou
name: 谋蒋干
status: auto-draft
sourceHash: cd269963191371806427e07edc6b4aa0650e8e6eb151c14898327f148ca6334f
---

# 谋蒋干（jianggan_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋蒋干（jianggan_mou）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：16（变体（谋）；无检查引用：明访；长文本技能：明访）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`cd2699631913`
- 同族其他技能组（技能组不同，不合并）：[SP蒋干（jianggan_sp）](../generals/jianggan_sp.md)、[蒋干（jianggan）](../generals/jianggan.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 明访**：「明访」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 明访**：「明访」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **补牌分配 · 急辩**：「急辩」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋蒋干（jianggan_mou） | 3 / male / wei | `brawl` | 牌差 / 多摸牌 | 明访、急辩 | auto-draft |

## 技能组与差异

### 明访（jianggan_mou_mingfang）

- 谋蒋干（jianggan_mou） · `jianggan_mou_mingfang`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：①回合开始时，你可令一名其他角色展示一张手牌，以此法展示的牌在其手牌中时，其受到的伤害+1；②出牌阶段开始时，你可与一名其他角色拼点。若你赢，你对其造成1点伤害且本回合结束阶段可再次拼点；若你没赢，你摸一张牌并与其横置。
  - 引用：实现 5 处（`src/engine/game-actions/pindian.ts`×2、`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/game-actions/skill-asks.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 急辩（jianggan_mou_jibian）

- 谋蒋干（jianggan_mou） · `jianggan_mou_jibian`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你拼点时，可以摸至多三张牌。若如此做，你本次拼点的牌点数-X。（X为本次摸牌数）
  - 引用：实现 4 处（`src/engine/game-actions/pindian.ts`×4）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zero-assert.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋蒋干）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 明访**（谋蒋干）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **联动 · 明访**（谋蒋干）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **时机 · 急辩**（谋蒋干）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 急辩**（谋蒋干）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋蒋干（jianggan_mou）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：谋（基武将：蒋干（jianggan））
- 技能：明访（`jianggan_mou_mingfang`）、急辩（`jianggan_mou_jibian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=jianggan_mou
```
