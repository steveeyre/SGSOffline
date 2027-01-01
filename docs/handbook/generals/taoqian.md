---
schema: 3
id: taoqian
name: 陶谦
status: auto-draft
sourceHash: 8db3eee59e1147f78cb3f8779d006858eafecf32956ad3696d2f1ddb66da4702
guideCovers: ["给牌目标·揖让"]
---

# 陶谦（taoqian）

## 形态详情

- 技能组：陶谦（taoqian）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：10
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`8db3eee59e11`

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：招祸（`taoqian_zhaohe`）、义襄（`taoqian_yixiang`）、揖让（`taoqian_yirang`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 义襄**：「义襄」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **发动时机 · 揖让**：「揖让」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 招祸（taoqian_zhaohe）

- 陶谦（taoqian） · `taoqian_zhaohe`（锁定技（locked）；濒死时（on_dying））
  - 权威描述：锁定技，当其他角色进入濒死状态时，若你的体力上限大于1，你将体力上限减至1点，然后你摸减少的上限数张牌。
  - 引用：实现 1 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

### 义襄（taoqian_yixiang）

- 陶谦（taoqian） · `taoqian_yixiang`（被动技（passive）；on_used_as_target）
  - 权威描述：每回合限一次，当你成为一名体力值大于你的角色使用牌的目标后，你可以从牌堆中随机获得一张你没有的基本牌。
  - 引用：实现 4 处（`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/brawl-passive-new-skills.ts`×2）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-state.ts`×3、`checks/engine/_checks-ai-strategy-e.ts`×1）；登记：否
- 文本一致性：一致

### 揖让（taoqian_yirang）

- 陶谦（taoqian） · `taoqian_yirang`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以将若干张非基本牌交给一名其他角色，然后若其体力上限大于你，将体力上限增至与该角色相同并回复X点体力（X为你给出的牌数）。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-brawl-state.ts`×5、`checks/engine/_checks-brawl-defense-5.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀：狂摸14张的一血高达？现版本陶谦对局发挥如何（站点：网易订阅）](https://www.163.com/dy/article/KH5FC5PF0546I6UX.html)
- [2] [三国杀移动版 陶谦 武将技能与身份适应（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-info.html?id=305)

### 招祸

- 回血点数等于给出的牌数，给牌越多回得越多；自己留基本牌（杀、闪、桃、酒）维持回合外防御，配合招祸减上限后摸牌的高手牌储备打后续回合。（来源：[1]）
- 招祸会让自己体力上限压到1点并同步摸牌，手牌储备虽厚但身板脆；揖让回血与加上限是主要保命手段，不要在队友血线紧张时把牌全塞给敌方。（来源：[2]）

### 揖让

- 出牌阶段开始时，你可以将所有非基本牌交给一名其他角色，然后若其体力上限大于你，将体力上限增至与该角色相同并回复X点体力（X为你给出的牌数）。（来源：[1]）
- **给牌目标**：优先选体力上限高于自己的队友为目标；上限比你高的目标才能触发加上限与回血，交给上限不高的队友只完成给牌、拿不到后续收益。（来源：[1]）
- 揖让在出牌阶段开始时发动，手上的非基本牌（含装备区外的装备牌、锦囊、坐骑）会一并交出，回合内难以保留高质量牌；交牌前先决定这回合要打的牌，别把关键锦囊或武器交出去。（来源：[1]）
- 揖让选体力上限较高的角色作为给牌对象，借此抬高自己的体力上限；队友在场上时可多给出一些牌，换取更多回血。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（陶谦）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **机制 · 招祸**（陶谦）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 义襄**（陶谦）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 义襄**（陶谦）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 揖让**（陶谦）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 揖让**（陶谦）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **回复 · 揖让**（陶谦）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=taoqian
```
