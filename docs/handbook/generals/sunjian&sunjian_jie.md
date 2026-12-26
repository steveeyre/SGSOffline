---
schema: 3
id: sunjian
name: 孙坚 / 界孙坚
status: auto-draft
sourceHash: 27479ff1c4b4ea35b6f730d192f16176c120507d5bfd8f943fdf0d22ef3f616f
---

# 孙坚 / 界孙坚（sunjian）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：孙坚（sunjian）、界孙坚（sunjian_jie）
- 定位：防御 / 肉盾；牌差 / 多摸牌
- 合并形态数：2
- 审校优先级：15（主公技模式差异；变体（界））
- 需作者确认：6 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`27479ff1c4b4`
- 同族其他技能组（技能组不同，不合并）：[闪孙坚（sunjian_shan）](../generals/sunjian_shan.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「英魂」上的文本/数值不同（涉及 孙坚、界孙坚）：哪些操作可共用、哪些必须按形态分开？
- [ ] **发动时机 · 英魂**：「英魂」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 英魂**：「英魂」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **补牌分配 · 破虏**：「破虏」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **卖血安全线 · 武烈**：「武烈」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **使用时机 · 武烈**：「武烈」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孙坚（sunjian） | 4 / male / wu | `classic2013` | 防御 / 肉盾 | 英魂、破虏 | auto-draft |
| 界孙坚（sunjian_jie） | 5 / male / wu | `balance`、`balance_ext`、`brawl` | 牌差 / 多摸牌 | 英魂、武烈、破虏 | auto-draft |

## 技能组与差异

### 英魂（sunjian_yinghun）

- 孙坚（sunjian）、界孙坚（sunjian_jie） · `sunjian_yinghun`（主动技（active）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，若你已受伤，可令一名其他角色：摸X张牌然后弃一张牌；或摸一张牌然后弃X张牌（X为你已损失的体力值）。
  - 权威描述：准备阶段，你可令一名其他角色：摸X张牌然后弃一张牌；或摸一张牌然后弃X张牌（X为你已损失的体力值）。
  - 引用：实现 4 处（`src/engine/turn-start-phase.ts`×2、`src/engine/hand-tendency.ts`×1、`src/modes/FightTheLandlord/landlord-draft.ts`×1）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-skills-1.ts`×5、`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-brawl-state.ts`×2 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 破虏（sunjian_polu）

- 孙坚（sunjian）、界孙坚（sunjian_jie） · `sunjian_polu`（被动技（passive）；on_killed；主公技）
  - 权威描述：主公技，当吴势力角色杀死一名角色或死亡后，你可以令任意名角色各摸X+1张牌（X为你此前发动过此技能的次数）。
  - 引用：实现 1 处（`src/engine/game-actions/lord-more-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-shixie.ts`×2）；登记：否
- 文本一致性：一致

### 武烈（sunjian_wulie）

- 界孙坚（sunjian_jie） · `sunjian_wulie`（限定技（limited）；回合结束时（on_turn_end））
  - 权威描述：限定技，结束阶段，你可以失去任意点体力，令等量的其他角色各获得1个“烈”标记（有“烈”的角色受到伤害时，防止此伤害，然后移去“烈”）。
  - 引用：实现 7 处（`src/engine/turn-end-phase.ts`×3、`src/engine/game-actions/respond-confirm-cases.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1 等 5 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-1.ts`×2、`checks/engine/_checks-spec-optional-3.ts`×2、`checks/engine/_checks-skills-2.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孙坚）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 英魂**（孙坚、界孙坚）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **复用 · 英魂**（孙坚）：与 界孙坚 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 破虏**（孙坚、界孙坚）：触发时机 on_killed：确认触发条件与是否值得发动，别错过响应窗口。
- **模式 · 破虏**（孙坚、界孙坚）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。
- **复用 · 破虏**（孙坚）：与 界孙坚 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **定位**（界孙坚）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **风险**（界孙坚）：卖血标签：确认这一下不会直接进入对手斩杀线；有桃/救兵时再考虑吃伤害换收益。
- **复用 · 英魂**（界孙坚）：与 孙坚 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 武烈**（界孙坚）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 武烈**（界孙坚）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 武烈**（界孙坚）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **边界 · 武烈**（界孙坚）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **复用 · 破虏**（界孙坚）：与 孙坚 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 孙坚（sunjian）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wu
- 将池：`classic2013`
- 变体关系：无
- 技能：英魂（`sunjian_yinghun`）、破虏（`sunjian_polu`）

### 界孙坚（sunjian_jie）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：5 / male / wu
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：界（基武将：孙坚（sunjian））
- 副标签：防御/团队保护、卖血
- 技能：英魂（`sunjian_yinghun`）、武烈（`sunjian_wulie`）、破虏（`sunjian_polu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunjian
```
