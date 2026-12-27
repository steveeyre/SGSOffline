---
schema: 3
id: zhangliao
name: 张辽 / 界张辽
status: auto-draft
sourceHash: ed744cb5d67db07804ee684fb27694231140c8547a27dbab6d47831ebe61b8e0
---

# 张辽 / 界张辽（zhangliao）

## 形态详情

- 技能组：张辽（zhangliao）、界张辽（zhangliao_jie）
- 定位：牌差 / 偷牌；控制 / 减少手牌
- 合并形态数：2
- 审校优先级：5（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`ed744cb5d67d`
- 同族其他技能组（技能组不同，不合并）：[谋张辽（zhangliao_mou）](../generals/zhangliao_mou.md)、[闪张辽（zhangliao_shan）](../generals/zhangliao_shan.md)、[神张辽（zhangliao_shen）](../generals/zhangliao_shen.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张辽（zhangliao） | 4 / male / wei | `classic2013` | 牌差 / 偷牌 | 突袭 | auto-draft |
| 界张辽（zhangliao_jie） | 4 / male / wei | `balance`、`balance_ext`、`brawl` | 控制 / 减少手牌 | 突袭 | auto-draft |

### 张辽（zhangliao）

- 定位：牌差 / 偷牌
- 体力/性别/势力：4 / male / wei
- 将池：`classic2013`
- 变体关系：无
- 技能：突袭（`zhangliao_tuxi`）

### 界张辽（zhangliao_jie）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wei
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：界（基武将：张辽（zhangliao））
- 技能：突袭（`zhangliao_jie_tuxi`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhangliao.json`。

## 技能组与差异

### 突袭（zhangliao_tuxi）

- 界张辽（zhangliao_jie） · `zhangliao_jie_tuxi`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段结束时，你可以弃置至多两张手牌，选择等量名其他角色，获得其各一张手牌。
  - 引用：实现 15 处（`src/engine/turn-phase-flow.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/respond-skill-activate.ts`×2 等 9 个文件）；AI 3 处（`src/engine/local-ai.ts`×2、`src/engine/ai-skill-option.ts`×1）；检查 22 处（`checks/engine/_checks-engine-rules.ts`×8、`checks/engine/_checks-ai.ts`×6、`checks/engine/_checks-skills-1.ts`×4 等 5 个文件）；登记：否
- 张辽（zhangliao） · `zhangliao_tuxi`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段，你可以放弃摸牌，改为获得至多两名角色的各一张手牌。
  - 引用：实现 8 处（`src/engine/turn-phase-flow.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-batch.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 20 处（`checks/engine/_checks-engine-rules.ts`×8、`checks/engine/_checks-ai.ts`×6、`checks/engine/_checks-skills-1.ts`×3 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界限突破张辽攻略（三国杀OL官网）](https://www.sanguosha.com/news/20170220_6126_1618)
- [2] [张辽玩法分析（哔哩哔哩）](https://www.bilibili.com/opus/1066085314673508358)

### 突袭

- 突袭每回合优先发动，目标是刚行动完、手牌少、依赖手牌的核心（华佗、张角、小乔等）以及当前集火目标；不要偷即将行动且手牌多的敌人。（来源：[1]）
- 对确认手中有好牌或状态很差只剩保命牌的敌人发动突袭；尽量选择更多敌人分摊偷牌。（来源：[2]）

### 标准张辽

- 放弃摸牌拿至多两名敌人各一张，尽量偷满两人，稳定制造2牌差；偷到的闪/桃/无懈留作回合外防御。（来源：[1]）

### 界张辽

- 偷牌数受自己少摸牌数与目标手牌数限制，非必要不要把手牌囤太多；手牌多时嘲讽低，可先用掉手牌再靠突袭补牌。（来源：[1]）

### 禁偷/失效场景

- 被兵粮寸断跳过摸牌阶段时不能突袭；确认目标手里是废牌或场上不足两名有手牌敌人时可放弃。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张辽）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 突袭**（张辽、界张辽）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **定位**（界张辽）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **代价 · 突袭**（界张辽）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangliao
```
