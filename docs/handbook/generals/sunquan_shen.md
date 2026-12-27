---
schema: 3
id: sunquan_shen
name: 神孙权
status: auto-draft
sourceHash: b654eefcf73d4d89a0bc7974d9149f9aa5b0cd3fe8f04623d97d16feeb53f896
---

# 神孙权（sunquan_shen）

## 形态详情

- 技能组：神孙权（sunquan_shen）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：9（变体（神））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：3 条操作逻辑
- 本文件源哈希：`b654eefcf73d`
- 同族其他技能组（技能组不同，不合并）：[孙权 / 孙权-竞（sunquan）](../generals/sunquan&sunquan_jing.md)、[SP孙权（sunquan_sp）](../generals/sunquan_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 神孙权（sunquan_shen） | 4 / male / wu | `brawl` | 牌差 / 多摸牌 | 驭衡、帝力 | auto-draft |

### 神孙权（sunquan_shen）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：神（基武将：孙权（sunquan））
- 副标签：牌差/爆发式牌差
- 技能：驭衡（`sunquan_shen_yuheng`）、帝力（`sunquan_shen_dianli`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/sunquan_shen.json`。

## 技能组与差异

### 驭衡（sunquan_shen_yuheng）

- 神孙权（sunquan_shen） · `sunquan_shen_yuheng`（锁定技（locked）；回合开始时（on_turn_start））
  - 权威描述：锁定技，回合开始时，你弃置任意张花色不同的牌，从技能池中随机抽取并获得等量个技能，然后本回合结束时，你失去这些技能，摸失去的技能数张牌。
  - 引用：实现 3 处（`src/engine/turn-start-phase.ts`×2、`src/engine/game-actions/skill-asks.ts`×1）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-3b.ts`×2）；登记：否
- 文本一致性：一致

### 帝力（sunquan_shen_dianli）

- 神孙权（sunquan_shen） · `sunquan_shen_dianli`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，当你的技能数大于体力上限时，你减1点体力上限，失去任意个其他技能并获得技能“圣质”“权道”“持纲”中的前等量个。
  - 引用：实现 5 处（`src/engine/game-actions/skill-asks.ts`×5）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-3b.ts`×5）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【神孙权全攻略2.0】看了包学废（驭衡技能库篇）（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&tid=1269721&extra=page%3D22&ordertype=1)
- [2] [【山河图神孙权攻略】圣质茂东至尊（站点：三国杀官方社区）](https://club.sanguosha.com/thread-1738761-1-1.html)

### 驭衡代价取舍

- 回合开始弃置任意张花色不同的牌，从技能池随机抽取等量个技能，回合结束失去这些技能并摸失去技能数张牌；弃牌越多抽技能越多，回合末回收的牌也对应，优先弃冗余不同花色牌，别把关键装备或防御牌打散。（来源：[1]）

### 觉醒后帝力

- 技能数大于体力上限时减1点体力上限，失去任意个其他技能并获得圣质、权道、持纲中的前等量个；优先失去无关紧要的非锁定技，保留能持续输出或防御的技能。（来源：[1]）

### 驭衡

- 驭衡最好多弃置以增加获得关键技能的概率；每张弃牌须花色不同，先把手牌按花色归类，避免凑不出不同花色而少抽技能；觉醒时只失去三个无关紧要的技能即可。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（神孙权）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 驭衡**（神孙权）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 驭衡**（神孙权）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 驭衡**（神孙权）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 帝力**（神孙权）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunquan_shen
```
