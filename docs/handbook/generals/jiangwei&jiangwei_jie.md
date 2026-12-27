---
schema: 3
id: jiangwei
name: 姜维 / 界姜维
status: auto-draft
sourceHash: 045b2625221a4e3470e58fb9721265a74492f8dea006afb378bb07f45da84536
---

# 姜维 / 界姜维（jiangwei）

## 形态详情

- 技能组：姜维（jiangwei）、界姜维（jiangwei_jie）
- 定位：牌差 / 破坏手牌；控制 / 减少手牌
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`045b2625221a`
- 同族其他技能组（技能组不同，不合并）：[谋姜维（jiangwei_mou）](../generals/jiangwei_mou.md)、[SP姜维（jiangwei_sp）](../generals/jiangwei_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 姜维（jiangwei） | 4 / male / shu | `classic2013`、`balance`、`balance_ext` | 牌差 / 破坏手牌 | 挑衅、志继 | auto-draft |
| 界姜维（jiangwei_jie） | 4 / male / shu | `brawl` | 控制 / 减少手牌 | 挑衅、志继 | auto-draft |

### 姜维（jiangwei）

- 定位：牌差 / 破坏手牌
- 体力/性别/势力：4 / male / shu
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：挑衅（`jiangwei_tiaoxin`）、志继（`jiangwei_zhiji`）

### 界姜维（jiangwei_jie）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：界（基武将：姜维（jiangwei））
- 副标签：牌堆顶
- 技能：挑衅（`jiangwei_jie_tiaoxin`）、志继（`jiangwei_jie_zhiji`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/jiangwei.json`。

## 技能组与差异

### 挑衅（jiangwei_tiaoxin）

- 界姜维（jiangwei_jie） · `jiangwei_jie_tiaoxin`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令一名其他角色选择一项：1.若你在其攻击范围内，对你使用一张【杀】；2.令你弃置其一张牌。
  - 引用：实现 6 处（`src/engine/game-actions/skill-use.ts`×2、`src/engine/skill-state.ts`×2、`src/engine/general-meta.ts`×1 等 4 个文件）；AI 7 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×2、`src/engine/ai-skill-option.ts`×1）；检查 13 处（`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-ai.ts`×2、`checks/engine/_checks-phase-limit-95.ts`×2 等 8 个文件）；登记：否
- 姜维（jiangwei） · `jiangwei_tiaoxin`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，指定一名你在其攻击范围内的角色，该角色须对你使用一张【杀】，否则你弃其一张牌。
  - 引用：实现 6 处（`src/engine/game-actions/skill-use.ts`×2、`src/engine/skill-state.ts`×2、`src/engine/general-meta.ts`×1 等 4 个文件）；AI 7 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×2、`src/engine/ai-skill-option.ts`×1）；检查 10 处（`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-ai.ts`×2、`checks/engine/_checks-phase-limit-95.ts`×2 等 6 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 志继（jiangwei_zhiji）

- 界姜维（jiangwei_jie） · `jiangwei_jie_zhiji`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若你没有手牌，你选择一项：1.回复1点体力；2.摸两张牌。若如此做，你减1点体力上限，获得技能“观星”。
  - 引用：实现 3 处（`src/engine/general-meta.ts`×1、`src/engine/hand-tendency.ts`×1、`src/engine/turn-start-phase.ts`×1）；AI 2 处（`src/engine/ai-taunt.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-skills-1.ts`×1、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 姜维（jiangwei） · `jiangwei_zhiji`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若你没有手牌，你须回复1点体力或摸两张牌，然后减1点体力上限，获得技能"观星"。
  - 引用：实现 3 处（`src/engine/general-meta.ts`×1、`src/engine/hand-tendency.ts`×1、`src/engine/turn-start-phase.ts`×1）；AI 2 处（`src/engine/ai-taunt.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_variant-text-data.ts`×1、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀姜维武将攻略（站点：三国杀移动版官网）](https://www.sanguosha.cn/guide-info-147.html)
- [2] [三国杀姜维技能介绍与玩法解析（站点：九游）](https://www.9game.cn/news/7793712.html)

### 形态差异

- 标姜维挑衅只能指定你在其攻击范围内的角色（对方杀得到你）；界姜维挑衅令其他角色选择对你出杀或被你弃牌，可卡距离稳定拆牌。（来源：[1]）
- 标/界志继均为准备阶段空手牌觉醒，回1血或摸两牌，减1点体力上限并获得观星；界姜维觉醒后得界观星，控顶更灵活。（来源：[1]）

### 挑衅时机

- 出牌阶段先用挑衅骗杀/拆牌，再出真杀；标姜维慎点能反杀你的强命敌（界马超、界徐盛等），界姜维可大胆挑衅距离够不到你的目标。（来源：[1]）

### 挑衅代价

- 优先挑手牌少、留杀概率低的角色；自己有八卦阵等防具时可大胆挑衅手牌不多的角色，别把防御牌交出去换拆牌。（来源：[1]）

### 志继补牌

- 觉醒回血还是摸两牌按场面选——残血先回血，血量健康再摸两牌；观星控顶优先保自己下家判定，无改判需求再把控顶效果留给下家。（来源：[1]）

### 挑衅

- 挑衅是出牌阶段限一次的主动技，先确认距离和对方手牌再发动；手里无闪、距离又够得到自己时，挑衅等于送杀，先走位或留防御牌。（来源：[2]）
- 挑衅弃掉的是对方手牌（对方不响应出杀才弃），挑握有关键牌的目标拆；自己手里的桃、闪不要为了配合觉醒空手牌而提前打光。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（姜维）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 挑衅**（姜维、界姜维）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 挑衅**（姜维、界姜维）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 挑衅**（姜维、界姜维）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 志继**（姜维、界姜维）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **回复 · 志继**（姜维、界姜维）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **定位**（界姜维）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **操作**（界姜维）：牌堆顶标签：先看当前判定/下家摸牌需求，再决定是否改牌堆顶。
- **代价 · 挑衅**（界姜维）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=jiangwei
```
