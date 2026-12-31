---
schema: 3
id: sunjian
name: 孙坚 / 界孙坚
status: auto-draft
sourceHash: e10a6eeef7fc0273699498d12bac0c7b522c5db8f5a42ec2ed2b103fe81de13d
guideCovers: ["形态差异","发动时机·英魂","补牌分配·英魂","补牌分配·破虏","卖血安全线·武烈","使用时机·武烈"]
---

# 孙坚 / 界孙坚（sunjian）

## 形态详情

- 技能组：孙坚（sunjian）、界孙坚（sunjian_jie）
- 定位：防御 / 肉盾；牌差 / 多摸牌
- 合并形态数：2
- 审校优先级：15（主公技模式差异；变体（界））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`e10a6eeef7fc`
- 同族其他技能组（技能组不同，不合并）：[闪孙坚（sunjian_shan）](../generals/sunjian_shan.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孙坚（sunjian） | 4 / male / wu | `classic2013` | 防御 / 肉盾 | 英魂、破虏 | auto-draft |
| 界孙坚（sunjian_jie） | 5 / male / wu | `balance`、`balance_ext`、`brawl` | 牌差 / 多摸牌 | 英魂、武烈、破虏 | auto-draft |

### 孙坚（sunjian）

- 变体关系：无
- 技能：英魂（`sunjian_yinghun`）、破虏（`sunjian_polu`）

### 界孙坚（sunjian_jie）

- 变体关系：界（基武将：孙坚（sunjian））
- 副标签：防御/团队保护、卖血
- 技能：英魂（`sunjian_yinghun`）、武烈（`sunjian_wulie`）、破虏（`sunjian_polu`）

## 技能组与差异

### 英魂（sunjian_yinghun）

- 孙坚（sunjian）、界孙坚（sunjian_jie） · `sunjian_yinghun`（主动技（active）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，若你已受伤，可令一名其他角色：摸X张牌然后弃一张牌；或摸一张牌然后弃X张牌（X为你已损失的体力值）。
  - 权威描述：准备阶段，你可令一名其他角色：摸X张牌然后弃一张牌；或摸一张牌然后弃X张牌（X为你已损失的体力值）。
  - 引用：实现 4 处（`src/engine/turn-start-phase.ts`×2、`src/engine/hand-tendency.ts`×1、`src/modes/FightTheLandlord/landlord-draft.ts`×1）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-skills-1.ts`×5、`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-brawl-state.ts`×2 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 破虏（sunjian_polu）

- 孙坚（sunjian）、界孙坚（sunjian_jie） · `sunjian_polu`（被动技（passive）；on_killed；主公技）
  - 权威描述：主公技，当吴势力角色杀死一名角色或死亡后，你可以令任意名角色各摸X+1张牌（X为你此前发动过此技能的次数）。
  - 引用：实现 1 处（`src/engine/game-actions/lord-more-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-shixie.ts`×2、`checks/engine/_checks-brawl-offense-61.ts`×1）；登记：否
- 文本一致性：一致

### 武烈（sunjian_wulie）

- 界孙坚（sunjian_jie） · `sunjian_wulie`（限定技（limited）；回合结束时（on_turn_end））
  - 权威描述：限定技，结束阶段，你可以失去任意点体力，令等量的其他角色各获得1个“烈”标记（有“烈”的角色受到伤害时，防止此伤害，然后移去“烈”）。
  - 引用：实现 7 处（`src/engine/turn-end-phase.ts`×3、`src/engine/game-actions/respond-confirm-cases.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1 等 5 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-1.ts`×2、`checks/engine/_checks-spec-optional-3.ts`×2、`checks/engine/_checks-skills-2.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀界孙坚/孙坚玩法攻略（三国杀移动版 / 哔哩哔哩 / 官方社区 / 咸话）](https://www.sanguosha.cn/pc/hero-detail-283.html)

### 英魂

- **形态差异**：标孙坚的【英魂】需已受伤才能发动，界孙坚的【英魂】无此限制；【武烈】为界孙坚独有，标孙坚没有。其余【英魂】/【破虏】操作共用，按当前形态文本执行。（来源：[1]）
- 英魂时机：准备阶段选一名其他角色，X=你已损失的体力；对队友优先选项1（摸X张弃1张，X≥2时是大补牌；X=1时选项1也只让队友摸1弃1），对敌人优先选项2（摸1弃X）扒手牌与防御，X越大越优先扒敌方核心。（来源：[1]）
- **补牌分配**：给队友补牌后其要弃1张，优先给手牌少、能把牌用掉的队友；对敌方用选项2时选手牌最多、最依赖防御牌的角色，扒掉闪/桃/无懈；可适当卖血提高X，但不要压到1血裸奔。（来源：[1]）

### 破虏

- 主公技，仅4v4等有主公位的模式生效（统率三军/2v2/斗地主无主公位时不生效）；当吴势力角色杀死一名角色或死亡后，可以令任意名角色各摸X+1张牌（X为此前发动次数）。尽量配合吴势力队友参与击杀，次数会越滚越多；自己死亡时也能发动，临终把牌给核心/队友。（来源：[1]）

### 武烈

- 武烈使用时机：界孙坚限定技，结束阶段失去任意点体力，令等量其他角色各获得1个“烈”（受伤时防止此伤害并移去）；优先给即将被集火或敌方有爆发伤害的核心队友，最好在致死伤害到来前提前给；孙坚死亡后“烈”仍在。（来源：[1]）
- 武烈安全线：失去几点体力就少几点血，开之前确认自己留够防御/桃或已脱离危险；不要无脑全卖到1血；每名角色只有1个“烈”只能挡一次伤害，限定技一局一次，留给关键保核/保命时机。（来源：[1]）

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

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunjian
```
