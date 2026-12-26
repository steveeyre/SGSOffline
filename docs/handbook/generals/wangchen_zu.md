---
schema: 3
id: wangchen_zu
name: 族王沈
status: auto-draft
sourceHash: cb7a76a2794d38f359af31e7daccb04eb5199dd86f97946124a79629b2dd0d4f
---

# 族王沈（wangchen_zu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：族王沈（wangchen_zu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：16（变体（族）；长文本技能：岸然；无检查引用：中流）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`cb7a76a2794d`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 岸然**：「岸然」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 岸然**：「岸然」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **卖血安全线 · 告变**：「告变」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **转化优先级 · 中流**：「中流」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族王沈（wangchen_zu） | 3 / male / wei | `brawl` | 牌差 / 多摸牌 | 岸然、告变、中流 | auto-draft |

## 技能组与差异

### 岸然（wangchen_zu_anran）

- 族王沈（wangchen_zu） · `wangchen_zu_anran`（主动技（active）；on_action_start）
  - 权威描述：出牌阶段开始时，或当你受到伤害时，你可以选择一项：1.摸X张牌；2.令至多X名角色各摸一张牌（X为发动此技能的次数且至多为4）。若如此做，获得了“岸然”牌的角色于本回合使用的下一张牌不能为“岸然”牌。
  - 引用：实现 7 处（`src/engine/game-actions/wangchen-zu-skills.ts`×7）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-wangchen-zu.ts`×5、`checks/engine/_checks-spec-optional-17.ts`×2）；登记：否
- 文本一致性：一致

### 告变（wangchen_zu_gaobian）

- 族王沈（wangchen_zu） · `wangchen_zu_gaobian`（锁定技（locked）；回合结束时（on_turn_end））
  - 权威描述：锁定技，其他角色的回合结束时，若本回合仅有一名角色受到过伤害，你令受伤角色选择一项：1.使用本回合进入弃牌堆的一张【杀】；2.失去一点体力。
  - 引用：实现 5 处（`src/engine/game-actions/wangchen-zu-skills.ts`×5）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-wangchen-zu.ts`×1）；登记：否
- 文本一致性：一致

### 中流（wangchen_zu_zhongliu）

- 族王沈（wangchen_zu） · `wangchen_zu_zhongliu`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你使用牌时，若此牌不为同族角色的手牌，你武将牌上的技能视为未发动过。
  - 引用：实现 1 处（`src/engine/game-actions/wangchen-zu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族王沈）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 岸然**（族王沈）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **机制 · 告变**（族王沈）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **机制 · 中流**（族王沈）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 中流**（族王沈）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 族王沈（wangchen_zu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 副标签：控制/限制出牌
- 技能：岸然（`wangchen_zu_anran`）、告变（`wangchen_zu_gaobian`）、中流（`wangchen_zu_zhongliu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangchen_zu
```
