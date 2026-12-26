---
schema: 3
id: zhoubuyi
name: 周不疑
status: auto-draft
sourceHash: 4e40a6a0c1e0f6a9843f6e1ecaa793a3ae067bec59e2060deb6c366e8e013652
---

# 周不疑（zhoubuyi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：周不疑（zhoubuyi）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：6
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`4e40a6a0c1e0`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 四论**：「四论」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 四论**：「四论」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 周不疑（zhoubuyi） | 3 / male / wei | `brawl` | 防御 / 肉盾 | 十计、四论 | auto-draft |

## 技能组与差异

### 十计（zhoubuyi_shiji）

- 周不疑（zhoubuyi） · `zhoubuyi_shiji`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：一名角色的结束阶段，若其本回合未造成过伤害，你可以声明一种普通锦囊牌的牌名（没有目标角色与默认目标为自己的牌除外，每种牌名每轮限一次），然后其可以将一张牌当你声明的牌使用（其不能指定自己为目标）。
  - 引用：实现 7 处（`src/engine/game-actions/skill-asks-branches.ts`×4、`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/activation-preselect.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-skills-22.ts`×4、`checks/engine/_checks-skills-4.ts`×3、`checks/engine/_checks-spec-optional-25.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

### 四论（zhoubuyi_silun）

- 周不疑（zhoubuyi） · `zhoubuyi_silun`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，或当你受到伤害后，你可以摸四张牌，然后依次重复以下操作四次：将一张牌置于场上、牌堆顶或牌堆底（装备区里牌数因此变化的角色复原其武将牌）。
  - 引用：实现 9 处（`src/engine/game-actions/damage-triggers.ts`×3、`src/engine/game-actions/skill-asks-branches.ts`×2、`src/engine/game-actions/skill-hooks.ts`×2 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_legal-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（周不疑）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 十计**（周不疑）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 十计**（周不疑）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 四论**（周不疑）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 周不疑（zhoubuyi）

- 定位：防御 / 肉盾
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：十计（`zhoubuyi_shiji`）、四论（`zhoubuyi_silun`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhoubuyi
```
