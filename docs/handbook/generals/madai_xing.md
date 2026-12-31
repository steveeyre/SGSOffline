---
schema: 3
id: madai_xing
name: 星马岱
status: auto-draft
sourceHash: 6a4550bb75bf4d3755c238fd507d7a05d20cb35f1aa01e2196a9d82633206905
guideCovers: ["卖血安全线·隐锋","补牌分配·陇骁","使用时机·决仇","发动时机·决仇"]
---

# 星马岱（madai_xing）

## 形态详情

- 技能组：星马岱（madai_xing）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：10
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`6a4550bb75bf`

- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：马术（`madai_mashu`）、隐锋（`madai_xing_yinfeng`）、陇骁（`madai_xing_longxiao`）、决仇（`madai_xing_juechou`）
- 审校状态：auto-draft

## 技能组与差异

### 马术（madai_mashu）

- 星马岱（madai_xing） · `madai_mashu`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你计算与其他角色的距离-1。
  - 引用：实现 1 处（`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-5.ts`×1）；登记：否
- 文本一致性：一致

### 隐锋（madai_xing_yinfeng）

- 星马岱（madai_xing） · `madai_xing_yinfeng`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，当你造成伤害时或者受到伤害时，你选择一项：【1】令伤害来源与受伤角色本回合无法回复体力；【2】受伤角色获得此伤害牌，并于此伤害结算完毕后减少1点体力上限。
  - 引用：实现 7 处（`src/engine/game-actions/madai-xing-skills.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-5.ts`×2、`checks/engine/_checks-brawl-offense-7.ts`×1）；登记：否
- 文本一致性：一致

### 陇骁（madai_xing_longxiao）

- 星马岱（madai_xing） · `madai_xing_longxiao`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，一名角色的体力上限变化时，你摸一张牌；你对已损失体力值小于你的角色使用牌不计入次数限制。
  - 引用：实现 3 处（`src/engine/game-actions/base.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-5.ts`×1）；登记：否
- 文本一致性：一致

### 决仇（madai_xing_juechou）

- 星马岱（madai_xing） · `madai_xing_juechou`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可以令距离1以内的所有角色各将其体力上限调整至与其当前体力值相同。
  - 引用：实现 4 处（`src/engine/game-actions/madai-xing-skills.ts`×4）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-5.ts`×4、`checks/engine/_checks-brawl-offense-7.ts`×1、`checks/engine/_limited-offer-check.ts`×1）；登记：是
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀星马岱-技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-detail-692.html)
- [2] [锐评星马岱的技能强度与缺点（站点：三国杀咸话）](https://xhgame.sanguosha.cn/club/detail.html?id=13107610)
- [3] [三国杀：重铸十块钱荣光我辈义不容辞！星马岱强度如何？（站点：今日头条）](http://m.toutiao.com/group/7708234528082657802/)

### 隐锋

- 隐锋卖血安全线：造成或受到伤害时二选一：①伤害来源与受伤角色本回合无法回复体力；②受伤角色获得此伤害牌，结算后减1点体力上限。确信能把对方打进濒死时选①，封死桃、酒与技能回血；自己血线低时选②回收伤害牌，避免自己被队友救回后白挨打。（来源：[1]）
- 隐锋是锁定技，自己受伤也必须二选一；面对卖血武将时对方可触发技能并拿到你的伤害牌，不要为了扣上限硬打卖血将。（来源：[1]）
- 隐锋体力高时选第一项勉强不算负面，可克制靠回复打后手的武将；体力低时只能选第二项，否则无法被自己或队友用桃酒救起。（来源：[2]）

### 陇骁

- 陇骁补牌分配：任意角色体力上限变化时你摸一张牌；对已损失体力值小于你的角色使用牌不计入次数。自己挨打选②掉上限可触发陇骁再摸一张，等于卖一滴血回两张牌；注意控制自己与目标的已损失体力差，以持续多出牌。（来源：[1]）
- 陇骁想多摸牌需要多名角色血量同时变化；常规最大收益是减一马把自己与左右两名角色的体力上限一起改变，配合公孙康、神太史慈这类类型武将理论上限更高。（来源：[2]）

### 决仇

- 决仇使用时机：限定技，出牌阶段令距离1以内所有角色（含自己）各将体力上限调整至与当前体力值相同；残局压敌方残血上限、或配合陇骁多摸牌时再交，一局只交一次。（来源：[1]）
- 决仇发动时机：优先在集火目标残血、身边敌人上限虚高时发动；配合能同时改变多名角色上限的武将可多摸牌；开局满血局不要交决仇。（来源：[1]）
- 确信能把对方打进濒死时选封回血选项最稳妥；免伤防不住，只是封住本回合恢复体力，决仇作为一次性压上限手段，留给残局关键回合。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（星马岱）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 马术**（星马岱）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 马术**（星马岱）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **复用 · 马术**（星马岱）：与 界马岱 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **机制 · 隐锋**（星马岱）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **回复 · 隐锋**（星马岱）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **机制 · 陇骁**（星马岱）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 决仇**（星马岱）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 决仇**（星马岱）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 决仇**（星马岱）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **目标 · 决仇**（星马岱）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=madai_xing
```
