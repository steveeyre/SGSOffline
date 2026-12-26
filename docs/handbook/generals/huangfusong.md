---
schema: 3
id: huangfusong
name: 皇甫嵩
status: auto-draft
sourceHash: ff216256e8d1309146ffb5196ab5264e1ca5fd768f0f9a386f2a7a1401493bf6
---

# 皇甫嵩（huangfusong）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：皇甫嵩（huangfusong）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：6
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`ff216256e8d1`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 焰靖**：「焰靖」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **卖血安全线 · 奋钺**：「奋钺」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 奋钺**：「奋钺」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 皇甫嵩（huangfusong） | 4 / male / qun | `brawl` | 直伤 / 技能直伤 | 焰靖、奋钺 | auto-draft |

## 技能组与差异

### 焰靖（huangfusong_yanjing）

- 皇甫嵩（huangfusong） · `huangfusong_yanjing`（主动技（active）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以指定一名其他角色，对其造成1点火焰伤害，然后跳过本回合下X个阶段，跳过其下回合第X个阶段（X为其体力值）。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/generals-shared.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-ai-legality.ts`×2、`checks/engine/_checks-generals-shared.ts`×1）；登记：否
- 文本一致性：一致

### 奋钺（huangfusong_fenyue）

- 皇甫嵩（huangfusong） · `huangfusong_fenyue`（主动技（active）；回合结束时（on_turn_end））
  - 权威描述：转换技，每回合结束时，若本回合你受到过伤害，或有角色受到过属性伤害，你可以：阳：摸两张牌；阴：使用一张牌。
  - 引用：实现 4 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/conversion-skill.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-ai-legality.ts`×1、`checks/engine/_checks-generals-shared.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（皇甫嵩）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 焰靖**（皇甫嵩）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 奋钺**（皇甫嵩）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 奋钺**（皇甫嵩）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 皇甫嵩（huangfusong）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 副标签：控制/限制出牌
- 技能：焰靖（`huangfusong_yanjing`）、奋钺（`huangfusong_fenyue`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huangfusong
```
