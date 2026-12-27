---
schema: 3
id: diaochan
name: 貂蝉 / 界貂蝉
status: auto-draft
sourceHash: 06ec0e4294b1c7d16d1f7ec5d25c0dd95d252484fe20bdb56fc15cad71406aaa
---

# 貂蝉 / 界貂蝉（diaochan）

## 形态详情

- 技能组：貂蝉（diaochan）、界貂蝉（diaochan_jie）
- 定位：直伤 / 决斗
- 合并形态数：2
- 审校优先级：7（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`06ec0e4294b1`
- 同族其他技能组（技能组不同，不合并）：[SP貂蝉（diaochan_sp）](../generals/diaochan_sp.md)、[神貂蝉（diaochan_shen）](../generals/diaochan_shen.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 貂蝉（diaochan） | 3 / female / qun | `classic2013`、`balance`、`balance_ext` | 直伤 / 决斗 | 离间、闭月 | auto-draft |
| 界貂蝉（diaochan_jie） | 3 / female / qun | `brawl` | 直伤 / 决斗 | 巧计、闭月 | auto-draft |

### 貂蝉（diaochan）

- 定位：直伤 / 决斗
- 体力/性别/势力：3 / female / qun
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：离间（`diaochan_lijian`）、闭月（`diaochan_biyue`）

### 界貂蝉（diaochan_jie）

- 定位：直伤 / 决斗
- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：界（基武将：貂蝉（diaochan））
- 技能：巧计（`diaochan_jie_qiaoji`）、闭月（`diaochan_jie_biyue`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/diaochan.json`。

## 技能组与差异

### 离间（diaochan_lijian）

- 貂蝉（diaochan） · `diaochan_lijian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置一张牌，依次选择两名男性角色，视为后者对前者使用一张【决斗】（此【决斗】可被【无懈可击】响应）。
  - 引用：实现 7 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/game-actions/options.ts`×1、`src/engine/general-meta.ts`×1 等 4 个文件）；AI 6 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×2）；检查 9 处（`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-skills-2b.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

### 闭月（diaochan_biyue）

- 貂蝉（diaochan） · `diaochan_biyue`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以摸一张牌。
  - 引用：实现 5 处（`src/engine/turn-finish.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 12 处（`checks/engine/_checks-skills-1.ts`×4、`checks/engine/_rule-reconcile-check.ts`×3、`checks/engine/_checks-skills-10.ts`×2 等 6 个文件）；登记：否
- 界貂蝉（diaochan_jie） · `diaochan_jie_biyue`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，若你有手牌，则你可以摸一张牌，否则你可以摸两张牌。
  - 引用：实现 6 处（`src/engine/turn-finish.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 13 处（`checks/engine/_checks-skills-1.ts`×4、`checks/engine/_rule-reconcile-check.ts`×3、`checks/engine/_checks-skills-10.ts`×2 等 6 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 巧计（diaochan_qiaoji）

- 界貂蝉（diaochan_jie） · `diaochan_jie_qiaoji`（锁定技（locked）；on_game_start）
  - 权威描述：锁定技，游戏开始时，你从以下两个技能中选择一个获得：离间、离魂。
  - 引用：实现 6 处（`src/engine/game-actions/setup.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/options.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-skills-2b.ts`×5、`checks/engine/_legal-check.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [标准版武将：貂蝉攻略文（三国杀OL官网）](https://www.sanguosha.com/news/20161025_7443_2718)
- [2] [貂蝉技能解析（抖音百科）](https://m.baike.com/wiki/%E8%B2%82%E8%9D%89/20002135)

### 离间

- 出牌阶段限一次，弃1张牌选择两名男性角色，视为后者对前者使用决斗（可被无懈响应）；优先让敌方核心/残血男性当被决斗方，让有杀/卖血/无双的队友或敌方高攻男性当发起者，制造稳定1血或内耗。（来源：[1]）
- 离间无视距离，适合远端集火；让敌方高攻角色当决斗发起者去消耗其杀。（来源：[2]）

### 离间选择顺序

- 先点被决斗目标、再点决斗发起者；若想收残血敌人，让己方有杀男性当发起者；若想让敌人内耗，让敌方高攻/多杀男性当发起者；关键时先逼无懈再离间。（来源：[1]）

### 离间弃牌

- 用多余装备/废牌/黑杀等发动，不要弃桃/闪/无懈；装备区牌也可弃；场上不足两名男性时不能发动。（来源：[1]）

### 闭月

- 结束阶段摸1，稳定补牌增强回合外防御；界貂蝉若空手牌结束阶段可摸2，离间/出牌后可主动打空手牌贪2张，但要确保回合外安全。（来源：[1]）

### 巧计/形态

- 若拥有巧计，开局从离间与离魂中二选一；离间偏稳定输出/集火，离魂偏控制偷牌，按队伍缺输出还是缺控制选择；界貂蝉偏空手闭月补牌，标貂蝉稳定摸1。（来源：[1]）

### 3血脆皮

- 离间后注意留闪桃，不要为稳定1伤把自己打成空城被集火。（来源：[1]）

### 其他要点

- 保证手上1杀2闪，不乱耗手牌；被集火时优先保命。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（貂蝉、界貂蝉）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 离间**（貂蝉）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 离间**（貂蝉）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 离间**（貂蝉）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 离间**（貂蝉）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 闭月**（貂蝉、界貂蝉）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **机制 · 巧计**（界貂蝉）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=diaochan
```
