---
schema: 3
id: zhouchu
name: 周处
status: auto-draft
sourceHash: 027d58bb68f7e0fb29320eb192fa80813800dff0e43050a6157cc9c5e7f8b6bd
---

# 周处（zhouchu）

## 形态详情

- 技能组：周处（zhouchu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：13（无检查引用：善断；长文本技能：善断）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`027d58bb68f7`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 周处（zhouchu） | 4 / male / wu | `brawl` | 牌差 / 多摸牌 | 善断、义烈 | auto-draft |

### 周处（zhouchu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：善断（`zhouchu_shanduan`）、义烈（`zhouchu_yilie`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhouchu.json`。

## 技能组与差异

### 善断（zhouchu_shanduan）

- 周处（zhouchu） · `zhouchu_shanduan`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，①当你于回合外受到伤害后，你令你的可选数值（1，2，3，4）中一个最小的数值+1（至多加至9）直到你的下个回合结束。②你的对应阶段开始时，你将本阶段的对应数值改为本回合未选择过的一个数值（摸牌阶段，摸牌数；出牌阶段，攻击范围、使用【杀】的次数上限；弃牌阶段，手牌上限）。
  - 引用：实现 3 处（`src/engine/game-actions/damage-triggers.ts`×1、`src/engine/game-actions/skill-hooks.ts`×1、`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 义烈（zhouchu_yilie）

- 周处（zhouchu） · `zhouchu_yilie`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你需要使用基本牌时（每种基本牌每轮限一次），你可以将两张颜色相同的手牌当此牌使用。
  - 引用：实现 4 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/game-actions/brawl-passive-new-skills.ts`×1、`src/engine/game-actions/respond-tail.ts`×1）；AI 5 处（`src/engine/local-ai-play-tail.ts`×3、`src/engine/ai-respond-helpers.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-4.ts`×2）；登记：是
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀周处武将技能介绍：善断/义烈（站点：三国杀OL官网）](https://www.sanguosha.com/hero/518)
- [2] [三国杀OL武将技能评析：周处善断数值分配（站点：哔哩哔哩）](https://m.bilibili.com/opus/720028972182667497?bsource=toutiao_bilibilih5)

### 善断

- **卖血安全线**：回合外受伤后下回合分配数值最小值+1，数值递增到9；4血将，善断靠吃伤害叠数值打爆发，但不要为叠数值连续卖血，血线危险时优先把高数值分配到摸牌/手牌上限保防御。（来源：[1]）

### 义烈

- 义烈两张同色手牌转化一种基本牌，单看亏一张，需要另有摸牌途径配合；每轮每种基本牌限一次，红牌留着转化桃或杀，黑牌按场面取舍。（来源：[1]）

### 善断四个阶段开始时各选一个未用过的数值

- 摸牌阶段选摸牌数，出牌阶段选攻击范围与杀次数上限，弃牌阶段选手牌上限；受伤后最小数值+1，规划数值顺序，残局优先保摸牌数与手牌上限。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（周处）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 善断**（周处）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 善断**（周处）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **目标 · 善断**（周处）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 义烈**（周处）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 义烈**（周处）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhouchu
```
