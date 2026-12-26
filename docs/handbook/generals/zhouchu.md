---
schema: 3
id: zhouchu
name: 周处
status: auto-draft
sourceHash: fbc436fd421cb6202e7da532ff57863ae1a90bc3ab1b48764eb3c645785191f7
---

# 周处（zhouchu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：周处（zhouchu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：13（无检查引用：善断；长文本技能：善断）
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`fbc436fd421c`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 善断**：「善断」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 周处（zhouchu） | 4 / male / wu | `brawl` | 牌差 / 多摸牌 | 善断、义烈 | auto-draft |

## 技能组与差异

### 善断（zhouchu_shanduan）

- 周处（zhouchu） · `zhouchu_shanduan`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，①当你于回合外受到伤害后，你令你的可选数值（1，2，3，4）中一个最小的数值+1（至多加至9）直到你的下个回合结束。②你的对应阶段开始时，你将本阶段的对应数值改为本回合未选择过的一个数值（摸牌阶段，摸牌数；出牌阶段，攻击范围、使用【杀】的次数上限；弃牌阶段，手牌上限）。
  - 引用：实现 3 处（`src/engine/game-actions/damage-triggers.ts`×1、`src/engine/game-actions/skill-hooks.ts`×1、`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 义烈（zhouchu_yilie）

- 周处（zhouchu） · `zhouchu_yilie`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你需要使用基本牌时（每种基本牌每轮限一次），你可以将两张颜色相同的手牌当此牌使用。
  - 引用：实现 4 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/game-actions/brawl-passive-new-skills.ts`×1、`src/engine/game-actions/respond-tail.ts`×1）；AI 5 处（`src/engine/local-ai-play-tail.ts`×3、`src/engine/ai-respond-helpers.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-4.ts`×2）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（周处）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 善断**（周处）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 善断**（周处）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **目标 · 善断**（周处）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 义烈**（周处）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 义烈**（周处）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 周处（zhouchu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：善断（`zhouchu_shanduan`）、义烈（`zhouchu_yilie`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhouchu
```
