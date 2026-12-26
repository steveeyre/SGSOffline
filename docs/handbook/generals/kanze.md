---
schema: 3
id: kanze
name: 阚泽
status: auto-draft
sourceHash: 5b07fa8f3e678cdc07fa5adb67482ea1b2d18ce4d4cf8b73036bfcd9969cb857
---

# 阚泽（kanze）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：阚泽（kanze）
- 定位：牌差 / 破坏手牌
- 合并形态数：1
- 审校优先级：7（无检查引用：宽释）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`5b07fa8f3e67`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 下书**：「下书」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **卖血安全线 · 宽释**：「宽释」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 阚泽（kanze） | 3 / male / wu | `brawl` | 牌差 / 破坏手牌 | 下书、宽释 | auto-draft |

## 技能组与差异

### 下书（kanze_xiashu）

- 阚泽（kanze） · `kanze_xiashu`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以将所有手牌交给一名其他角色，令该角色展示任意张手牌，然后你选择一项：1.获得其展示的手牌；2.获得其未展示的手牌。
  - 引用：实现 8 处（`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 7 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-1.ts`×1）；登记：否
- 文本一致性：一致

### 宽释（kanze_kuanshi）

- 阚泽（kanze） · `kanze_kuanshi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以选择一名角色。直到你的下个回合开始前，该角色于一回合内受到第2点伤害后回复1点体力。
  - 引用：实现 3 处（`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（阚泽）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 下书**（阚泽）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 宽释**（阚泽）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **回复 · 宽释**（阚泽）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 阚泽（kanze）

- 定位：牌差 / 破坏手牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：无
- 副标签：给牌、防御/团队保护
- 技能：下书（`kanze_xiashu`）、宽释（`kanze_kuanshi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=kanze
```
