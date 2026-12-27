---
schema: 3
id: zhanghuyuechen
name: 张虎乐綝
status: auto-draft
sourceHash: 710e54ddf75f2f0a5d70a7cdf064331ce30df615ee730a3ce5b89d9a0a799a1d
---

# 张虎乐綝（zhanghuyuechen）

## 形态详情

- 技能组：张虎乐綝（zhanghuyuechen）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：12（无检查引用：突袭；无检查引用：骁果）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`710e54ddf75f`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张虎乐綝（zhanghuyuechen） | 4 / male / wei | `brawl` | 控制 / 减少手牌 | 袭爵、突袭、骁果 | auto-draft |

### 张虎乐綝（zhanghuyuechen）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 副标签：牌差/偷牌
- 技能：袭爵（`zhanghuyuechen_xijue`）、突袭（`zhanghuyuechen_tuxi`）、骁果（`zhanghuyuechen_xiaoguo`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhanghuyuechen.json`。

## 技能组与差异

### 袭爵（zhanghuyuechen_xijue）

- 张虎乐綝（zhanghuyuechen） · `zhanghuyuechen_xijue`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：①游戏开始时，或回合结束时，你获得X个“爵”标记（若为回合结束时，X为你本回合造成的伤害值；否则X为4）；②你可以移去1个“爵”标记，于对应时机发动一次“突袭”或“骁果”。
  - 引用：实现 5 处（`src/engine/game-actions/game-start.ts`×1、`src/engine/hand-tendency.ts`×1、`src/engine/turn-end-phase.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：一致

### 突袭（zhanghuyuechen_tuxi）

- 张虎乐綝（zhanghuyuechen） · `zhanghuyuechen_tuxi`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段，你可以少摸若干张牌，然后获得等量名其他角色的各一张手牌。
  - 引用：实现 1 处（`src/engine/turn-phase-flow.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 骁果（zhanghuyuechen_xiaoguo）

- 张虎乐綝（zhanghuyuechen） · `zhanghuyuechen_xiaoguo`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：其他角色的结束阶段，你可以弃置一张基本牌，令其选择一项：1.弃置一张装备牌，并令你摸一张牌；2.受到你对其造成的1点伤害。
  - 引用：实现 2 处（`src/engine/hand-tendency.ts`×1、`src/engine/turn-end-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀张虎乐綝武将技能介绍：袭爵/突袭/骁果（站点：三国杀OL官网）](https://www.sanguosha.com/hero/7000)
- [2] [浅谈新武将——张虎&乐綝：标记袭爵与父亲技能（站点：哔哩哔哩）](https://www.bilibili.com/opus/493000891982189875)
- [3] [12.29排位赛新武将上线公告：张虎乐綝技能（站点：三国杀OL官网）](https://www.sanguosha.com/news/20211227_3684_4310)

### 袭爵

- 游戏开始时获得4个“爵”；回合结束时，获得X个“爵”（X为本回合你造成的伤害值）。你可以移去1个“爵”，于对应时机发动一次突袭或骁果。（来源：[1]）

### 突袭

- **补牌分配**：突袭少摸几张就摸几名角色各一张手牌；优先摸敌人手牌压其防御，摸到的基本牌留着供骁果弃置，缺牌队友可酌情让其获得收益。（来源：[1]）
- 突袭多数情况摸到的基本牌可以补充骁果的发动频率；标记用完且回合内没造成伤害就白板，突袭抢来的基本牌要留作骁果素材，循环使用。（来源：[2]）

### 骁果

- **代价取舍**：弃置一张基本牌为代价；优先弃冗余基本牌，别把桃、关键杀弃掉；目标有装备时逼其弃装备换你摸牌，残血目标直接压1点伤害。（来源：[1]）
- **补牌分配**：骁果弃装备后自己摸一张，摸到的牌优先补自己防御；“爵”标记有限，回合内没造成伤害就补不回标记，不要乱用标记突袭/骁果。（来源：[1]）

### 骁果在其他角色结束阶段发动

- 弃一张基本牌，目标弃装备则你摸一张，否则受1点伤害；残局对残血目标优先打伤害，对装备成型目标逼其弃装备。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张虎乐綝）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 袭爵**（张虎乐綝）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 突袭**（张虎乐綝）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **时机 · 骁果**（张虎乐綝）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 骁果**（张虎乐綝）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhanghuyuechen
```
