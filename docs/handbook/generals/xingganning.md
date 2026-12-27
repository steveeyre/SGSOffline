---
schema: 3
id: xingganning
name: 星甘宁
status: auto-draft
sourceHash: 865eb84970c1b4c36b7b0562f60f27680923019721dee2925fcfd3775f3a9d45
---

# 星甘宁（xingganning）

## 形态详情

- 技能组：星甘宁（xingganning）
- 定位：牌差 / 少弃牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`865eb84970c1`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 星甘宁（xingganning） | 4 / male / wu | `brawl` | 牌差 / 少弃牌 | 锦帆、射却 | auto-draft |

### 星甘宁（xingganning）

- 定位：牌差 / 少弃牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：锦帆（`xingganning_jinfan`）、射却（`xingganning_sheque`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xingganning.json`。

## 技能组与差异

### 锦帆（xingganning_jinfan）

- 星甘宁（xingganning） · `xingganning_jinfan`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：①弃牌阶段开始时，你可以将若干张手牌置于你的武将牌上，称为“铃”（每种花色的“铃”至多各一张）。②你可以将“铃”当做你的手牌使用或打出。③当你的“铃”离开武将牌上时，你从牌堆中获得一张同花色的牌。
  - 引用：实现 6 处（`src/engine/turn-discard-phase.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-49.ts`×2、`checks/engine/_checks-xingganning.ts`×2）；登记：否
- 文本一致性：一致

### 射却（xingganning_sheque）

- 星甘宁（xingganning） · `xingganning_sheque`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：其他角色的准备阶段，若其装备区里有牌，你可以对其使用一张【杀】（此【杀】无视防具）。
  - 引用：实现 6 处（`src/engine/game-actions/xingganning-skills.ts`×5、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-xingganning.ts`×5、`checks/engine/_checks-spec-optional-13.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀星·甘宁 技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-detail-376.html)
- [2] [三国杀：全能的意思是全不能！星甘宁现状如何？（站点：网易）](https://www.163.com/dy/article/KVIIKS5D0546I6UX.html)
- [3] [三国杀：全能的意思是全不能！星甘宁现状如何？（站点：今日头条）](http://m.toutiao.com/group/7651931802390544905/)

### 锦帆

- 弃牌阶段开始时，你可以将若干张手牌置于武将牌上，称为“铃”（每种花色的铃至多各一张）；铃可当做手牌使用或打出，铃离开武将牌上时，你从牌堆获得一张同花色的牌。（来源：[1]）

### 其他要点

- 弃牌阶段优先把闪、桃、杀等关键牌存成铃，满花色铃相当于回合外多存一手牌，铃打出后再补同花色，防御不下降。（来源：[1]）
- 铃放满四张时回合外相当于凭空多四张牌，用铃时约等于从铃里拽一张到手，防御力没有下降，满状态很难处理。（来源：[2]）
- 可以把本要在弃牌阶段丢掉的牌放成铃，用铃时额外摸一张同花色，下回合再放回去，同花色铃可以循环。（来源：[3]）

### 射却触发频率不高

- 要对方装备区有牌、自己手里有杀才发动，对面无装备时射却就是白板，别指望它补输出。（来源：[2]）

### 星甘宁是单打独斗型

- 锦帆提供的是虚假的手牌上限，并不能靠为团队存牌辅助队友；打素将时发挥稳定，铃存牌对付界徐盛这类卖牌将有克制。（来源：[2]）

### 射却

- 射却为甘宁提供用牌能力，触发前提是其他人有装备；没杀可出时技能无法发动，进攻端要靠自己的手牌储备。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（星甘宁）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 锦帆**（星甘宁）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **留牌 · 锦帆**（星甘宁）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 射却**（星甘宁）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **边界 · 射却**（星甘宁）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xingganning
```
