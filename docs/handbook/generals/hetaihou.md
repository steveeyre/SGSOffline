---
schema: 3
id: hetaihou
name: 何太后
status: auto-draft
sourceHash: b9b7bb745ea8b3b575677542b7c19ea4709e493d5bb11e97794c87b4a67fbf33
guideCovers: ["转化优先级·鸩毒","代价取舍·鸩毒","补牌分配·戚乱"]
---

# 何太后（hetaihou）

## 形态详情

- 技能组：何太后（hetaihou）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：9 条操作逻辑
- 本文件源哈希：`b9b7bb745ea8`

- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：无
- 技能：鸩毒（`hetaihou_zhendu`）、戚乱（`hetaihou_qiluan`）
- 审校状态：auto-draft

## 技能组与差异

### 鸩毒（hetaihou_zhendu）

- 何太后（hetaihou） · `hetaihou_zhendu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：一名角色的出牌阶段开始时，你可以弃置一张手牌，依次执行以下所有项：1.令该角色视为使用一张【酒】；2.若该角色不为你，你对其造成1点伤害。
  - 引用：实现 8 处（`src/engine/game-actions/responses/direct-damage.ts`×3、`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/activation-preselect.ts`×1 等 5 个文件）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-brawl-offense-78.ts`×4、`checks/engine/_checks-zero-assert.ts`×3）；登记：否
- 文本一致性：一致

### 戚乱（hetaihou_qiluan）

- 何太后（hetaihou） · `hetaihou_qiluan`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：一名角色的回合结束时，你可以摸X张牌（X为你本回合杀死的角色数的两倍加本回合死亡的角色数）。
  - 引用：实现 4 处（`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/direct-damage.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-4b.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【核心团攻略】强制喝酒——何太后（站点：三国杀官方社区）](https://club.sanguosha.com/young/thread-1444465-1-1.html)
- [2] [三国杀：来来来，一人一口！何太后现版本还能上场吗（站点：网易订阅）](https://www.163.com/dy/article/KTIEU7640546I6UX.html)
- [3] [身份局 SP 何太后武将技能与提示（站点：三国杀十周年）](http://sanguosha.game.360.cn/211282862/211290420/211384657.html)

### 鸩毒

- **转化优先级**：发动只能弃手牌（不能弃装备区/判定区牌）；优先弃冗余锦囊与废牌，闪、桃等防御牌保留。（来源：[1]）
- **代价取舍**：每回合只能喂一次酒；对方没被打死，其出的杀吃到酒加成反打太后很痛，非残血目标慎用。（来源：[1]）
- 鸩毒先喂酒后结算伤害，目标被打进濒死不会因这口酒复活；被乐不思蜀跳过出牌阶段的角色无法发动鸩毒。（来源：[1]）
- 鸩毒是双刃剑：喂酒后对方本回合出杀伤害+1，压残血收人头才划算；满血敌方被喂酒后反打压力很大，不建议早回合贴脸喂。（来源：[2]）
- 鸩毒发动条件是有出牌阶段且在出牌阶段开始时；跳过出牌阶段（如乐不思蜀生效）时不能发动。（来源：[3]）

### 戚乱

- 一名角色回合结束时摸X张牌，X为你本回合杀死角色数的两倍加本回合死亡角色数；自己击杀倍数更高，队友死亡也有牌但更少。（来源：[1]）
- **补牌分配**：靠击杀拿牌差，优先收残血、无防目标；摸到的牌先留足回合外防御，再组织下一轮输出。（来源：[1]）
- 戚乱是典型K头技能：必须实质击杀角色才摸牌，打进濒死被救回不触发；回合内连杀两人可在回合结束摸六张左右，残局收割收益最高。（来源：[2]）
- 戚乱不要求用鸩毒击杀：回合内常规输出（杀、南蛮入侵、万箭齐发等）收头同样计入击杀数。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（何太后）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 鸩毒**（何太后）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **代价 · 鸩毒**（何太后）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 鸩毒**（何太后）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 戚乱**（何太后）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=hetaihou
```
