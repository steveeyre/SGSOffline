---
schema: 3
id: xiahouyuan
name: 夏侯渊 / 界夏侯渊
status: auto-draft
sourceHash: 600d5906ea9ca896f1ce3e71987c6f0341f278eb39b0c6585d28a3f9b52f9b9c
---

# 夏侯渊 / 界夏侯渊（xiahouyuan）

## 形态详情

- 技能组：夏侯渊（xiahouyuan）、界夏侯渊（xiahouyuan_jie）
- 定位：菜刀 / 多刀
- 合并形态数：2
- 审校优先级：13（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`600d5906ea9c`
- 同族其他技能组（技能组不同，不合并）：[SP夏侯渊（xiahouyuan_sp）](../generals/xiahouyuan_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 夏侯渊（xiahouyuan） | 4 / male / wei | `classic2013`、`balance`、`balance_ext` | 菜刀 / 多刀 | 神速 | auto-draft |
| 界夏侯渊（xiahouyuan_jie） | 4 / male / wei | `brawl` | 菜刀 / 多刀 | 神速、设变、整辎 | auto-draft |

### 夏侯渊（xiahouyuan）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / wei
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：神速（`xiahouyuan_shensu`）

### 界夏侯渊（xiahouyuan_jie）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：界（基武将：夏侯渊（xiahouyuan））
- 技能：神速（`xiahouyuan_jie_shensu`）、设变（`xiahouyuan_shebian`）、整辎（`xiahouyuan_zhengzi`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xiahouyuan.json`。

## 技能组与差异

### 神速（xiahouyuan_shensu）

- 界夏侯渊（xiahouyuan_jie） · `xiahouyuan_jie_shensu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：你可以选择至多三项：1.跳过判定阶段和摸牌阶段；2.跳过出牌阶段并弃置一张装备牌；3.翻面。你每选择一项，便视为你使用一张无距离限制的【杀】。
  - 引用：实现 10 处（`src/engine/turn-action-phase.ts`×2、`src/engine/turn-manager.ts`×2、`src/engine/turn-start-phase.ts`×2 等 7 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_variant-text-data.ts`×2）；登记：否
- 夏侯渊（xiahouyuan） · `xiahouyuan_shensu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：可选一至两项：①跳过判定和摸牌阶段；②跳过出牌阶段弃一张装备牌。每选一项视为对一名角色使用一张无距离限制的【杀】。
  - 引用：实现 9 处（`src/engine/turn-action-phase.ts`×2、`src/engine/turn-manager.ts`×2、`src/engine/turn-start-phase.ts`×2 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

### 设变（xiahouyuan_shebian）

- 界夏侯渊（xiahouyuan_jie） · `xiahouyuan_shebian`（被动技（passive）；on_hp_changed）
  - 权威描述：当你翻面时，你可以移动场上一张装备牌。
  - 引用：实现 4 处（`src/engine/game-actions/respond-tail.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zero-assert.ts`×2）；登记：否
- 文本一致性：一致

### 整辎（xiahouyuan_zhengzi）

- 界夏侯渊（xiahouyuan_jie） · `xiahouyuan_zhengzi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：回合结束时，若你于本回合造成了大于等于X点伤害（X为你的体力值），你可以回复1点体力并复原武将牌。
  - 引用：实现 3 处（`src/engine/game-actions/xiahouyuan-jie-skills.ts`×3）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-guojia-mou.ts`×2、`checks/engine/_checks-spec-optional-2.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀:夏侯渊 武将词条（神速/设变）（站点：萌娘百科）](https://mzh.moegirl.tw/%E4%B8%89%E5%9B%BD%E6%9D%80:%E5%A4%8F%E4%BE%AF%E6%B8%8A)
- [2] [【核心团攻略】神速破敌——夏侯渊（站点：三国杀官方社区）](https://club.sanguosha.com/young/thread-1445804-1-1.html)
- [3] [三国杀夏侯渊攻略（谋夏侯渊·整辎）（站点：TapTap）](https://www.taptap.cn/app/7035/strategy/entity/29381624)
- [4] [三国杀:兵贵神速!夏侯渊解析（站点：搜狐）](https://www.sohu.com/a/392790653_120099906)

### 形态差异

- 标准版神速可选一至两项：跳过判定和摸牌阶段，或跳过出牌阶段并弃一张装备牌，每选一项视为使用一张无距离限制的杀；界限突破版再加第三项跳过弃牌阶段并翻面，三项全选一回合可出三张无距离杀。（来源：[1]）

### 神速转化优先级

- 每项跳过阶段都对应一张无距离限制的普通杀；优先用跳判定摸牌阶段压敌血线，需要多刀收割时再弃装备跳出牌阶段，翻面项留到关键回合，避免反复翻面跳过自己回合。（来源：[1]）

### 神速代价取舍

- 第二项要弃置一张装备牌，第三项翻面；装备稀缺时别贪第三刀，翻面后下回合行动受限。设变：翻面时可移动场上一张装备牌，可转移敌方关键武器或防具，也可补自己装备为下一次神速做准备。（来源：[1]）

### 其他要点

- 达成条件后一回合内可以出三张普通杀，一般作为补刀使用；第一段跳判定也需先评估这张杀的收益，不要为出杀而空跳阶段，优先收割残血目标。（来源：[2]）

### 整辎

- 回合结束时若本回合造成伤害不小于自身体力值，可回复1点体力并复原武将牌；想触发整辎回血翻回，回合内要把伤害打足，神速多刀配合出牌阶段输出，翻面后尽快靠整辎复原。（来源：[3]）

### 神速

- 神速可一回合杀两次，突破后可杀三次；第三段跳弃牌阶段适合关键牌溢出时使用，弃牌阶段被跳过会少弃牌，注意手牌上限压力。设变翻面时转移关键装备，兼顾进攻与自保。（来源：[4]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（夏侯渊、界夏侯渊）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 神速**（夏侯渊、界夏侯渊）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 神速**（夏侯渊、界夏侯渊）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **结算 · 神速**（夏侯渊、界夏侯渊）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 神速**（夏侯渊、界夏侯渊）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **代价 · 神速**（界夏侯渊）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 神速**（界夏侯渊）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **时机 · 设变**（界夏侯渊）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 设变**（界夏侯渊）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **时机 · 整辎**（界夏侯渊）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **回复 · 整辎**（界夏侯渊）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xiahouyuan
```
