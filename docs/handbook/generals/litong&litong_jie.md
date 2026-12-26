---
schema: 3
id: litong
name: 李通 / 界李通
status: auto-draft
sourceHash: ece56b06bde376e279c0952c0d1b157317fb933ccf07b1d6ecb4ad6bd085fa58
---

# 李通 / 界李通（litong）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：李通（litong）、界李通（litong_jie）
- 定位：菜刀 / 多刀
- 合并形态数：2
- 审校优先级：5（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`ece56b06bde3`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「推锋」上的文本/数值不同（涉及 界李通、李通）：哪些操作可共用、哪些必须按形态分开？
- [ ] **卖血安全线 · 推锋**：「推锋」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 推锋**：「推锋」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 李通（litong） | 4 / male / wei | 未入池 | 菜刀 / 多刀 | 推锋 | auto-draft |
| 界李通（litong_jie） | 4 / male / wei | `brawl` | 菜刀 / 多刀 | 推锋 | auto-draft |

## 技能组与差异

### 推锋（litong_tuifeng）

- 界李通（litong_jie） · `litong_jie_tuifeng`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到或造成1点伤害后，你可以摸一张牌，然后将一张牌置于武将牌上，称为“锋”。你的准备阶段，你可以移去所有“锋”，摸等量的牌，然后本回合你使用【杀】无距离限制且次数上限+X（X为移去的“锋”数）。
  - 引用：实现 21 处（`src/engine/game-actions/litong-skills.ts`×6、`src/engine/game-actions/respond-confirm-cases.ts`×3、`src/engine/activation-preselect.ts`×2 等 9 个文件）；AI 4 处（`src/engine/ai-damage.ts`×2、`src/engine/local-ai.ts`×2）；检查 11 处（`checks/engine/_checks-litong-jie.ts`×4、`checks/engine/_checks-spec-optional-14.ts`×2、`checks/engine/_variant-text-data.ts`×2 等 6 个文件）；登记：否
- 李通（litong） · `litong_tuifeng`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到1点伤害后，你可以将一张牌置于武将牌上，称为“锋”。准备阶段，你移去所有“锋”，摸等量的牌，然后本回合你使用【杀】的次数上限+X（X为移去的“锋”数）。
  - 引用：实现 10 处（`src/engine/game-actions/litong-skills.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 9 个文件）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-1.ts`×1、`checks/engine/_checks-skills-4.ts`×1、`checks/engine/_variant-text-data.ts`×1 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（李通、界李通）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 推锋**（李通、界李通）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **目标 · 推锋**（界李通）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 李通（litong）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / wei
- 将池：未入池
- 变体关系：无
- 技能：推锋（`litong_tuifeng`）

### 界李通（litong_jie）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：界（基武将：李通（litong））
- 技能：推锋（`litong_jie_tuifeng`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=litong
```
