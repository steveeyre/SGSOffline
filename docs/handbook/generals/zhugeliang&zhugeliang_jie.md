---
schema: 3
id: zhugeliang
name: 诸葛亮 / 界诸葛亮
status: auto-draft
sourceHash: 713d85eb455fecfdeeb5730fdfdb54d17dc2378b4e39c18109eb255b6b2e0715
---

# 诸葛亮 / 界诸葛亮（zhugeliang）

## 形态详情

- 技能组：诸葛亮（zhugeliang）、界诸葛亮（zhugeliang_jie）
- 定位：控制 / 控制判定
- 合并形态数：2
- 审校优先级：7（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`713d85eb455f`
- 同族其他技能组（技能组不同，不合并）：[SP诸葛亮（zhugeliang_sp）](../generals/zhugeliang_sp.md)、[势诸葛亮（zhugeliang_shi）](../generals/zhugeliang_shi.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 诸葛亮（zhugeliang） | 3 / male / shu | `classic2013`、`balance`、`balance_ext` | 控制 / 控制判定 | 观星、空城 | auto-draft |
| 界诸葛亮（zhugeliang_jie） | 3 / male / shu | `brawl` | 控制 / 控制判定 | 观星、空城 | auto-draft |

### 诸葛亮（zhugeliang）

- 定位：控制 / 控制判定
- 体力/性别/势力：3 / male / shu
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：观星（`zhugeliang_guanxing`）、空城（`zhugeliang_kongcheng`）

### 界诸葛亮（zhugeliang_jie）

- 定位：控制 / 控制判定
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：界（基武将：诸葛亮（zhugeliang））
- 技能：观星（`zhugeliang_jie_guanxing`）、空城（`zhugeliang_kongcheng`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhugeliang.json`。

## 技能组与差异

### 观星（zhugeliang_guanxing）

- 诸葛亮（zhugeliang） · `zhugeliang_guanxing`（主动技（active）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，观看牌堆顶X张牌（X为存活角色数，最多5），以任意顺序置于牌堆顶或底。
  - 引用：实现 6 处（`src/engine/turn-start-phase.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_checks-skills-10.ts`×2、`checks/engine/_checks-skills-1.ts`×1 等 4 个文件）；登记：否
- 界诸葛亮（zhugeliang_jie） · `zhugeliang_jie_guanxing`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以观看牌堆顶的五张牌（当存活角色数小于4时改为三张），然后将这些牌以任意顺序置于牌堆顶或牌堆底。若你将这些牌均置于牌堆底，你可以于结束阶段再次“观星”。
  - 引用：实现 7 处（`src/engine/turn-start-phase.ts`×6、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-engine-rules.ts`×4、`checks/engine/_checks-skills-10.ts`×2、`checks/engine/_variant-text-data.ts`×2 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 空城（zhugeliang_kongcheng）

- 诸葛亮（zhugeliang）、界诸葛亮（zhugeliang_jie） · `zhugeliang_kongcheng`（锁定技（locked）；on_used_as_target）
  - 权威描述：锁定技，若你没有手牌，你不能成为【杀】或【决斗】的目标。
  - 引用：实现 7 处（`src/engine/general-meta.ts`×4、`src/engine/general-playbook.ts`×1、`src/engine/hand-tendency.ts`×1 等 4 个文件）；AI 10 处（`src/engine/ai-respond-helpers.ts`×2、`src/engine/ai-synergy.ts`×2、`src/engine/local-ai-play-tail.ts`×2 等 7 个文件）；检查 5 处（`checks/engine/_checks-ai-b.ts`×2、`checks/engine/_import-guard-check.ts`×2、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [经典再现——诸葛亮（三国杀移动版官网）](https://www.sanguosha.cn/guide-info-111.html)
- [2] [界诸葛亮攻略（三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=1447393)

### 观星优先看自己与下家/下下家

- 把当前回合要摸的好牌放顶给自己，把废牌/对手需要的牌放底限制下家，尤其控制乐不思蜀、兵粮寸断、闪电等判定。（来源：[1]）

### 标诸葛亮

- 观星数量为存活角色数且最多5；界诸葛亮存活≥4看5张、<4看3张；界观星若本回合把全部牌放牌堆底，结束阶段可再观一次，需要二次控场/给队友关键牌时用。（来源：[1]）

### 全放底要谨慎

- 全底后自己摸牌质量无保障，容易卡手/暴毙；除非需要二次观星控判定或牌堆顶全是废牌，否则优先控顶确保自己手牌。（来源：[1]）

### 空城

- 没有手牌时不能成为杀或决斗目标；装备牌容易帮助空城，基本牌容易卡手；不要为了空城强行弃光防御，安全位蓄爆/保留无懈闪更重要。（来源：[1]）
- 界诸葛亮适合反贼/22的1、2、3号位，不适合斗地主；空城只是防御技，不要为触发空城放弃团队关键牌。（来源：[2]）

### 控顶细节

- 多个判定后贴先判，注意排序；场上有敌方甄姬时牌堆底尽量红黑交错防洛神；空城配备藤甲防御最强，但怕火攻/南蛮万箭等非指定目标伤害。（来源：[1]）

### 团队配合

- 观星可给下家队友递关键牌/保证其判定天过，也可让敌方关键判定天中；后期人数少时观星控制力更强。（来源：[1]）

### 观星

- 观星前先想场上哪些武将能摸牌/控牌（如佐定、洛神、英姿类），避免辛苦控顶被对手过牌破坏。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（诸葛亮、界诸葛亮）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 观星**（诸葛亮、界诸葛亮）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **机制 · 空城**（诸葛亮、界诸葛亮）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **复用 · 空城**（诸葛亮）：与 界诸葛亮 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **复用 · 空城**（界诸葛亮）：与 诸葛亮 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugeliang
```
