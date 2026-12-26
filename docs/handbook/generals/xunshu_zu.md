---
schema: 3
id: xunshu_zu
name: 族荀淑
status: auto-draft
sourceHash: 78ca0857373dccb7a75af54dba2175af4c3a52e0621572ecfdddf44143f4acf7
---

# 族荀淑（xunshu_zu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：族荀淑（xunshu_zu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：13（变体（族））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`78ca0857373d`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 神君**：「神君」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **使用时机 · 八龙**：「八龙」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **卖血安全线 · 蹈节**：「蹈节」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族荀淑（xunshu_zu） | 3 / male / qun | `brawl` | 牌差 / 多摸牌 | 神君、八龙、蹈节 | auto-draft |

## 技能组与差异

### 神君（xunshu_zu_shenjun）

- 族荀淑（xunshu_zu） · `xunshu_zu_shenjun`（主动技（active）；使用牌时（on_use_card））
  - 权威描述：当一名角色使用【杀】或普通锦囊牌时，你展示所有与此牌同名的手牌并记为“神君”，本阶段结束时，你可以将X张牌当任意“神君”牌使用（X为“神君”牌数）。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/xunshu-zu-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-ai.ts`×2、`checks/engine/_checks-xunshu-zu.ts`×1）；登记：否
- 文本一致性：一致

### 八龙（xunshu_zu_balong）

- 族荀淑（xunshu_zu） · `xunshu_zu_balong`（锁定技（locked）；on_hp_changed）
  - 权威描述：锁定技，当你每回合体力值首次变化后，若你手牌中锦囊牌为唯一最多的类别，你展示手牌并将手牌摸至场上角色数张。
  - 引用：实现 1 处（`src/engine/game-actions/xunshu-zu-skills.ts`×1）；AI 3 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai-play.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-xunshu-zu.ts`×1）；登记：否
- 文本一致性：一致

### 蹈节（xunshu_zu_daojie）

- 族荀淑（xunshu_zu） · `xunshu_zu_daojie`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你每回合第一次使用非伤害普通锦囊牌结算结束后，你选择一项：1.失去1点体力；2.失去一个锁定技。然后令一名同族角色获得此牌。
  - 引用：实现 1 处（`src/engine/game-actions/options.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-xunshu-zu.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族荀淑）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 神君**（族荀淑）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **机制 · 八龙**（族荀淑）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 八龙**（族荀淑）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 蹈节**（族荀淑）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 蹈节**（族荀淑）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 蹈节**（族荀淑）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 族荀淑（xunshu_zu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 技能：神君（`xunshu_zu_shenjun`）、八龙（`xunshu_zu_balong`）、蹈节（`xunshu_zu_daojie`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xunshu_zu
```
