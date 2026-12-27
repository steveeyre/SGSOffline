---
schema: 3
id: xunshuang_zu
name: 族荀爽
status: auto-draft
sourceHash: cc7c10eb200718ba602ce6a55379c664a7c2028a4c458a9cdc83cdb69f376dca
---

# 族荀爽（xunshuang_zu）

## 形态详情

- 技能组：族荀爽（xunshuang_zu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：17（变体（族））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`cc7c10eb2007`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族荀爽（xunshuang_zu） | 3 / male / qun | `brawl` | 牌差 / 多摸牌 | 佯疾、耽道、清励、蹈节 | auto-draft |

### 族荀爽（xunshuang_zu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 技能：佯疾（`xunshuang_zu_banji`）、耽道（`xunshuang_zu_dandao`）、清励（`xunshuang_zu_qingli`）、蹈节（`xunshuang_zu_daojie`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xunshuang_zu.json`。

## 技能组与差异

### 佯疾（xunshuang_zu_banji）

- 族荀爽（xunshuang_zu） · `xunshuang_zu_banji`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，或你已损体力值变化过的阶段结束时，你可以使用一张牌。若此牌未造成伤害，你可以将一张牌当做【乐不思蜀】对当前回合角色使用。
  - 引用：实现 4 处（`src/engine/game-actions/zu-xun-lu-skills.ts`×3、`src/engine/game-actions/judge-extra-hooks.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-ai.ts`×3、`checks/engine/_checks-brawl-damage.ts`×1、`checks/engine/_checks-brawl-defs.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 耽道（xunshuang_zu_dandao）

- 族荀爽（xunshuang_zu） · `xunshuang_zu_dandao`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，每名角色首次判定后，你的体力上限 +1。
  - 引用：实现 1 处（`src/engine/game-actions/judge-extra-hooks.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 清励（xunshuang_zu_qingli）

- 族荀爽（xunshuang_zu） · `xunshuang_zu_qingli`（锁定技（locked）；回合结束时（on_turn_end））
  - 权威描述：锁定技，每回合结束时，你将手牌摸至已损失体力值（至多摸至 5）。
  - 引用：实现 1 处（`src/engine/game-actions/zu-xun-lu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 蹈节（xunshuang_zu_daojie）

- 族荀爽（xunshuang_zu） · `xunshuang_zu_daojie`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你每回合第一次使用非伤害普通锦囊牌结算结束后，你选择一项：1.失去 1 点体力；2.失去一个锁定技。然后令一名同族角色获得此牌。
  - 引用：实现 1 处（`src/engine/game-actions/options.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-brawl-phase.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [晏如斗地主九连胜：说说族荀爽的技巧（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&ordertype=1&tid=1740638)
- [2] [去惑0601OL正式服制图速递：荀爽技能一览（站点：哔哩哔哩）](https://www.bilibili.com/opus/1073381819859075081)

### 佯疾

- 准备阶段，或你已损体力值变化过的阶段结束时，你可以使用一张牌；若此牌未造成伤害，可将一张牌当乐不思蜀对当前回合角色使用。（来源：[1]）

### 多刀过牌思路

- 准备阶段先出一刀，出牌阶段再出杀，蹈节用锦囊掉血后还能再出一刀，回合结束清励补牌；留黑桃牌方便给对手贴乐。（来源：[1]）

### 耽道

- 每名角色首次判定后，你的体力上限+1；判定区有乐/兵/闪电时才触发，配合佯疾贴乐后判定可叠加上限增益。（来源：[1]）
- **使用时机**：判定发生在判定阶段，留意场上乐、兵、闪电何时判；自己被贴乐判定后也能触发耽道，上限提升后清励摸牌更多。（来源：[1]）

### 蹈节卖血安全线

- 每回合首次使用非伤害锦囊后，失1点体力或失去一个锁定技，再令同族角色获得此牌；缺乏回血能力，红牌卡手时不要反复蹈节掉血。（来源：[1]）

### 清励

- 每回合结束时将手牌摸至已损失体力值（至多5）；佯疾清牌后结束阶段补牌，注意控制手牌上限不要爆牌。（来源：[2]）

### 蹈节

- 蹈节为宗族技，把非伤害锦囊送给同族武将或自己；掉血与失锁定技二选一，残局血少时优先保锁定技。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族荀爽）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 佯疾**（族荀爽）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **机制 · 耽道**（族荀爽）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 耽道**（族荀爽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 耽道**（族荀爽）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **机制 · 清励**（族荀爽）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 清励**（族荀爽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 蹈节**（族荀爽）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 蹈节**（族荀爽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xunshuang_zu
```
