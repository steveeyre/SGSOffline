---
schema: 3
id: zumao
name: 祖茂
status: auto-draft
sourceHash: 34086437147af11bcaa6ce92f0c0513a18d14cbaae9ef39afd647f8dd71fa42c
---

# 祖茂（zumao）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：祖茂（zumao）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`34086437147a`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 引兵**：「引兵」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 祖茂（zumao） | 4 / male / wu | `balance_ext`、`brawl` | 牌差 / 多摸牌 | 引兵、绝地 | auto-draft |

## 技能组与差异

### 引兵（zumao_yinbing）

- 祖茂（zumao） · `zumao_yinbing`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：出牌阶段结束时，你可以将若干张非基本牌置于你的武将牌上；当你受到【杀】或【决斗】造成的伤害后，你移去一张“引兵”牌，然后摸一张牌。
  - 引用：实现 14 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/turn-discard-phase.ts`×3、`src/engine/activation-preselect.ts`×1 等 9 个文件）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 13 处（`checks/engine/_checks-skills-2.ts`×5、`checks/repo/_selectors-check.ts`×4、`checks/engine/_checks-spec-optional-20.ts`×2 等 5 个文件）；登记：否
- 文本一致性：一致

### 绝地（zumao_juedi）

- 祖茂（zumao） · `zumao_juedi`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，若你的武将牌上有“引兵”牌，你可以选择一项：1.移去所有“引兵”牌，将手牌摸至体力上限；2.令一名角色获得所有“引兵”牌，然后其回复1点体力并摸等量的牌。
  - 引用：实现 3 处（`src/engine/turn-start-phase.ts`×2、`src/engine/game-actions/options.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-2.ts`×3、`checks/engine/_legal-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（祖茂）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 引兵**（祖茂）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 绝地**（祖茂）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **回复 · 绝地**（祖茂）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 祖茂（zumao）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wu
- 将池：`balance_ext`、`brawl`
- 变体关系：无
- 副标签：额外摸牌
- 技能：引兵（`zumao_yinbing`）、绝地（`zumao_juedi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zumao
```
