---
schema: 3
id: liufeng_jie
name: 界刘封
status: auto-draft
sourceHash: fe2d88713b63d861aad2c3d39ed8fd78894ba7bd521b27b419c909b930ca1bdd
---

# 界刘封（liufeng_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界刘封（liufeng_jie）
- 定位：控制 / 控制距离
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`fe2d88713b63`
- 同族其他技能组（技能组不同，不合并）：[SP刘封（liufeng_sp）](../generals/liufeng_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 陷嗣**：「陷嗣」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **使用时机 · 侵凌**：「侵凌」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **转化优先级 · 侵凌**：「侵凌」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界刘封（liufeng_jie） | 4 / male / shu | `brawl` | 控制 / 控制距离 | 陷嗣、侵凌 | auto-draft |

## 技能组与差异

### 陷嗣（liufeng_xiansi）

- 界刘封（liufeng_jie） · `liufeng_xiansi`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：①准备阶段，你可以将至多两名角色的各一张牌置于你的武将牌上，称为“逆”；②其他角色可以移去两张“逆”，视为对你使用一张【杀】。
  - 引用：实现 10 处（`src/engine/turn-start-phase.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 8 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-40.ts`×2、`checks/engine/_checks-skills-1.ts`×1）；登记：否
- 文本一致性：一致

### 侵凌（liufeng_qinling）

- 界刘封（liufeng_jie） · `liufeng_qinling`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每回合限一次，你可以弃置一张牌，视为使用一张【杀】。若此【杀】造成了伤害，你摸一张牌，否则将你弃置的牌置为“逆”。
  - 引用：实现 3 处（`src/engine/game-actions/skill-use.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 6 处（`src/engine/local-ai-play.ts`×3、`src/engine/ai-forecast.ts`×1、`src/engine/ai-memory.ts`×1 等 4 个文件）；检查 6 处（`checks/engine/_checks-skills-27.ts`×4、`checks/engine/_checks-skills-2b.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界刘封）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 陷嗣**（界刘封）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 陷嗣**（界刘封）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 侵凌**（界刘封）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 侵凌**（界刘封）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 侵凌**（界刘封）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 侵凌**（界刘封）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界刘封（liufeng_jie）

- 定位：控制 / 控制距离
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：陷嗣（`liufeng_xiansi`）、侵凌（`liufeng_qinling`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liufeng_jie
```
