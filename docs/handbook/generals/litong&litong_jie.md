---
schema: 3
id: litong
name: 李通 / 界李通
status: auto-draft
sourceHash: 9168294c7e79a86f17e3f8fe50af87e2563f05b0e6a9fc3b376c7cb8ac2a78f6
---

# 李通 / 界李通（litong）

## 形态详情

- 技能组：李通（litong）、界李通（litong_jie）
- 定位：菜刀 / 多刀
- 合并形态数：2
- 审校优先级：5（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`9168294c7e79`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 李通（litong） | 4 / male / wei | 未入池 | 菜刀 / 多刀 | 推锋 | auto-draft |
| 界李通（litong_jie） | 4 / male / wei | `brawl` | 菜刀 / 多刀 | 推锋 | auto-draft |

### 李通（litong）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / wei
- 将池：未入池
- 变体关系：无
- 技能：推锋（`litong_tuifeng`）

### 界李通（litong_jie）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：界（基武将：李通（litong））
- 技能：推锋（`litong_jie_tuifeng`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/litong.json`。

## 技能组与差异

### 推锋（litong_tuifeng）

- 界李通（litong_jie） · `litong_jie_tuifeng`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到或造成1点伤害后，你可以摸一张牌，然后将一张牌置于武将牌上，称为“锋”。你的准备阶段，你可以移去所有“锋”，摸等量的牌，然后本回合你使用【杀】无距离限制且次数上限+X（X为移去的“锋”数）。
  - 引用：实现 21 处（`src/engine/game-actions/litong-skills.ts`×6、`src/engine/game-actions/respond-confirm-cases.ts`×3、`src/engine/activation-preselect.ts`×2 等 9 个文件）；AI 4 处（`src/engine/ai-damage.ts`×2、`src/engine/local-ai.ts`×2）；检查 11 处（`checks/engine/_checks-litong-jie.ts`×4、`checks/engine/_checks-spec-optional-14.ts`×2、`checks/engine/_variant-text-data.ts`×2 等 6 个文件）；登记：否
- 李通（litong） · `litong_tuifeng`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到1点伤害后，你可以将一张牌置于武将牌上，称为“锋”。准备阶段，你移去所有“锋”，摸等量的牌，然后本回合你使用【杀】的次数上限+X（X为移去的“锋”数）。
  - 引用：实现 10 处（`src/engine/game-actions/litong-skills.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 9 个文件）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-1.ts`×1、`checks/engine/_checks-skills-4.ts`×1、`checks/engine/_variant-text-data.ts`×1 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [李通推锋技能介绍与卖血节奏（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-detail-206.html)
- [2] [李通上架商城：推锋卖血流解析（站点：三国杀OL官网）](https://www.sanguosha.com/news/20170214_6432_3411)

### 形态差异

- 标李通仅受到 1 点伤害后可攒锋；界李通受到或造成 1 点伤害后都可攒锋，且攒锋前先摸一张牌；界版爆发回合出杀无距离限制，标版只增加出杀次数。（来源：[1]）

### 推锋卖血安全线

- 为下回合爆发可适度卖血，但不能随便卖；牌血双亏撑不到下回合就被打死，低血线先保防御，等队友发牌、回血再攒锋。（来源：[1]）

### 锋牌选择

- 放上锋的牌优先用无用牌、废装备，关键杀闪留在手里；准备阶段移去所有锋摸等量牌，锋越多下回合过牌与出杀次数越多。（来源：[1]）

### 补牌分配

- 爆发回合摸到的牌优先组多刀杀；提防乐不思蜀跳过回合，锋攒好被乐会浪费一轮。（来源：[1]）

### 按座次与场况判断何时卖血

- 敌人攻势越猛李通反打越狠，但前期无手牌支援时硬卖容易崩盘，需要刘备、糜竺类发牌将或回血队友配合。（来源：[2]）

### 其他要点

- 攒锋阶段保留手牌与装备质量，不要为多攒一张锋把防御牌压上去；爆发回合摸到的牌优先衔接杀与集火，不额外挥霍。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（李通、界李通）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 推锋**（李通、界李通）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **目标 · 推锋**（界李通）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=litong
```
