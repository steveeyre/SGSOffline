---
schema: 3
id: zhangliao_mou
name: 谋张辽
status: auto-draft
sourceHash: f7842cbe905409ae95f7fa65352ba4e8bf7eb540dd15ea3f8338483bb58dc2fc
---

# 谋张辽（zhangliao_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋张辽（zhangliao_mou）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：7（变体（谋））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`f7842cbe9054`
- 同族其他技能组（技能组不同，不合并）：[张辽 / 界张辽（zhangliao）](../generals/zhangliao&zhangliao_jie.md)、[闪张辽（zhangliao_shan）](../generals/zhangliao_shan.md)、[神张辽（zhangliao_shen）](../generals/zhangliao_shen.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 登锋**：「登锋」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 登锋**：「登锋」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋张辽（zhangliao_mou） | 4 / male / wei | `brawl` | 控制 / 减少手牌 | 突袭、登锋 | auto-draft |

## 技能组与差异

### 突袭（zhangliao_mou_tuxi）

- 谋张辽（zhangliao_mou） · `zhangliao_mou_tuxi`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：你的回合内限两次，当你不因此技能获得牌后，你可以将其中任意张牌置入弃牌堆，并获得至多 X 名其他角色各一张手牌（X 为你此次以此法置入弃牌堆的牌数），然后你可以依次选择是否重铸获得的牌。
  - 引用：实现 4 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/zhangliao-mou-skills.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-skills-5.ts`×6、`checks/engine/_checks-skills-17.ts`×2、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

### 登锋（zhangliao_mou_dengfeng）

- 谋张辽（zhangliao_mou） · `zhangliao_mou_dengfeng`（主动技（active）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以选择一名其他角色并选择一项：1.选择其装备区里至多两张牌，令其获得之；2.你从牌堆中获得一张【杀】。背水：失去 1 点体力。
  - 引用：实现 4 处（`src/engine/turn-start-phase.ts`×2、`src/engine/game-actions/zhangliao-mou-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-skills-5.ts`×6、`checks/engine/_checks-spec-optional-23.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋张辽）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 突袭**（谋张辽）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **时机 · 登锋**（谋张辽）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋张辽（zhangliao_mou）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：谋（基武将：张辽（zhangliao））
- 技能：突袭（`zhangliao_mou_tuxi`）、登锋（`zhangliao_mou_dengfeng`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangliao_mou
```
