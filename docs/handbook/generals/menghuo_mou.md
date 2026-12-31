---
schema: 3
id: menghuo_mou
name: 谋孟获
status: auto-draft
sourceHash: f0e60398bb1f99f0b8103d460776c4d33d48f6492dc0b1bb6759430dd61c4fce
guideCovers: ["使用时机·击虚","发动时机·击虚","给牌目标·再砺","使用时机·再砺"]
---

# 谋孟获（menghuo_mou）

## 形态详情

- 技能组：谋孟获（menghuo_mou）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：11（变体（谋））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：11 条操作逻辑
- 本文件源哈希：`f0e60398bb1f`
- 同族其他技能组（技能组不同，不合并）：[孟获（menghuo）](../generals/menghuo.md)、[SP孟获（menghuo_sp）](../generals/menghuo_sp.md)、[界孟获（menghuo_jie）](../generals/menghuo_jie.md)

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：谋（基武将：孟获（menghuo））
- 技能：击虚（`menghuo_mou_jixu`）、再砺（`menghuo_mou_zaili`）
- 审校状态：auto-draft

## 技能组与差异

### 击虚（menghuo_mou_jixu）

- 谋孟获（menghuo_mou） · `menghuo_mou_jixu`（主动技（active）；使用牌时（on_use_card））
  - 权威描述：每回合限一次，你使用伤害牌时，你可观看一个目标的手牌并可用一张手牌交换其中一张。若交换牌中有能响应该伤害牌的牌，你摸两张牌。你使用伤害牌后，若造成了伤害，你可将若干张牌当【决斗】对等量角色使用。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/generals-shared.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-ai-legality.ts`×4、`checks/engine/_rule-reconcile-check.ts`×2、`checks/engine/_checks-ai.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 再砺（menghuo_mou_zaili）

- 谋孟获（menghuo_mou） · `menghuo_mou_zaili`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每回合限一次，当本回合弃牌堆中【杀】的数量等于你的已损体力值时，你可将这些【杀】交给一名角色，然后“击虚”视为未发动过。
  - 引用：实现 1 处（`src/engine/game-actions/generals-shared.ts`×1）；AI 4 处（`src/engine/local-ai-play-candidates.ts`×3、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-generals-shared.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [谋孟获体验（击虚/再砺解析）（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mobile=no&mod=viewthread&tid=2442886)
- [2] [谋孟获武将体验分析（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?authorid=405715&mobile=no&mod=viewthread&tid=2446194)
- [3] [谋孟获体验：击虚与再砺要点（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mobile=1&mod=viewthread&tid=2441593)

### 击虚

- 每回合限一次，使用伤害牌时，你可以观看一个目标的手牌并用一张手牌交换其中一张；若交换牌中有能响应该伤害牌的牌，你摸两张牌。使用伤害牌造成伤害后，你可将任意张牌当【决斗】对等量角色使用。（来源：[1]）
- **使用时机**：用杀、决斗、南蛮等伤害牌指定目标后先看牌换牌；对面无闪时不必贪两张摸牌，避免把闪递回去导致打不出伤害，触发不了后半段印决斗。（来源：[1]）
- **发动时机**：造成伤害后才触发印决斗；换牌后优先保证这张伤害牌能命中，再用等量牌印决斗压等量目标。（来源：[1]）
- 击虚换牌可先换掉敌方关键牌（闪、桃），保证后续决斗打中；换牌本身附带看牌收益，可配合调整目标花色单一。（来源：[2]）
- 再砺后击虚视为未发动过，回合内若还有输出牌可续打；正常一回合一刀时，刷新收益有限，不必为刷新硬等再砺。（来源：[2]）
- 打上限的两个前置：先确保打出一点伤害，再用再砺刷新击虚续输出；回收的杀是定向找到的伤害牌，优先留给自己下一刀。（来源：[3]）

### 再砺

- **给牌目标**：回收的杀可交给自己补伤害牌，也可交给需要杀的队友；先满足条件（掉血数=弃牌堆杀数）再发动，满血时无法触发。（来源：[1]）
- **使用时机**：结算为插入性质，判定牌若是杀也计入弃牌堆；再砺后刷新击虚，方便回合内再来一波输出。（来源：[1]）
- 再砺捡杀需要受伤才触发：三血掉一血、弃牌堆一张杀即可回收；两血则需两张杀，以此类推。（来源：[2]）
- 再砺的杀数与已损体力都是动态变化：已有一张杀进弃牌堆时受伤可触发；已损一点血时再有人用杀进弃牌堆也可触发。（来源：[3]）

### 其他要点

- 伤害锦囊指定后换无懈也能触发摸牌；实战不要贪两张摸牌，把敌方能用的响应牌递回去反而断了伤害链。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋孟获）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 击虚**（谋孟获）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 击虚**（谋孟获）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 再砺**（谋孟获）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 再砺**（谋孟获）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 再砺**（谋孟获）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=menghuo_mou
```
