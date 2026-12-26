---
schema: 3
id: lvbu_mou
name: 谋吕布
status: auto-draft
sourceHash: 642eb4e7f1bb0c5214d771e2cbeacedf7f20352beee69335b4c441691bd3092b
---

# 谋吕布（lvbu_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋吕布（lvbu_mou）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：14（变体（谋）；无检查引用：无双）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`642eb4e7f1bb`
- 同族其他技能组（技能组不同，不合并）：[吕布 / 界吕布 / 吕布-竞（lvbu）](../generals/lvbu&lvbu_jie&lvbu_jing.md)、[神吕布（lvbu_shen）](../generals/lvbu_shen.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 无双**：「无双」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **转化优先级 · 利驭**：「利驭」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **补牌分配 · 利驭**：「利驭」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋吕布（lvbu_mou） | 5 / male / qun | `brawl` | 菜刀 / 强中 | 无双、利驭 | auto-draft |

## 技能组与差异

### 无双（lvbu_mou_wushuang）

- 谋吕布（lvbu_mou） · `lvbu_mou_wushuang`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，①你使用的【杀】需两张【闪】才能抵消；与你进行【决斗】的角色每次需要打出两张【杀】。②每回合限一次，若对方没有使用或者打出【杀】或【闪】，则此【杀】或【决斗】对其造成的伤害+1。
  - 引用：实现 3 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/huanjie-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×2、`src/engine/ai-forecast.ts`×1、`src/engine/ai-respond-branches.ts`×1 等 5 个文件）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 利驭（lvbu_mou_liyu）

- 谋吕布（lvbu_mou） · `lvbu_mou_liyu`（被动技（passive）；on_damage_dealt）
  - 权威描述：当你使用【杀】对其他角色造成伤害后，你可以获得其区域里至多等同于伤害数张牌，若你获得的牌不包含装备牌，则其摸一张牌，否则视为你对其指定的另一名其他角色使用一张【决斗】。
  - 引用：实现 5 处（`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/huanjie-skills.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-spec-optional-49.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋吕布）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 无双**（谋吕布）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 无双**（谋吕布）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 利驭**（谋吕布）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 利驭**（谋吕布）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋吕布（lvbu_mou）

- 定位：菜刀 / 强中
- 体力/性别/势力：5 / male / qun
- 将池：`brawl`
- 变体关系：谋（基武将：吕布（lvbu））
- 技能：无双（`lvbu_mou_wushuang`）、利驭（`lvbu_mou_liyu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lvbu_mou
```
