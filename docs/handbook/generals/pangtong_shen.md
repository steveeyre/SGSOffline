---
schema: 3
id: pangtong_shen
name: 神庞统
status: auto-draft
sourceHash: 48ee3f42ea3cca10fa3661048284f547cb8924c016a4330e7e671ba454f4c983
---

# 神庞统（pangtong_shen）

## 形态详情

- 技能组：神庞统（pangtong_shen）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：11（变体（神））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：12 条操作逻辑
- 本文件源哈希：`48ee3f42ea3c`
- 同族其他技能组（技能组不同，不合并）：[SP庞统（pangtong_sp）](../generals/pangtong_sp.md)、[界庞统（pangtong_jie）](../generals/pangtong_jie.md)、[谋庞统（pangtong_mou）](../generals/pangtong_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 神庞统（pangtong_shen） | 1 / male / shu | `brawl` | 直伤 / 技能直伤 | 鸾锁、凤燎、鹍浴 | auto-draft |

### 神庞统（pangtong_shen）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：1 / male / shu
- 将池：`brawl`
- 变体关系：神（未找到同名基武将，按独立卡处理）
- 技能：鸾锁（`pangtong_shen_luansuo`）、凤燎（`pangtong_shen_fengliao`）、鹍浴（`pangtong_shen_kunyu`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/pangtong_shen.json`。

## 技能组与差异

### 鸾锁（pangtong_shen_luansuo）

- 神庞统（pangtong_shen） · `pangtong_shen_luansuo`（锁定技（locked）；回合开始时（on_turn_start））
  - 权威描述：锁定技，回合开始时，本回合所有角色：1.不能弃置手牌；2.手牌视为【铁索连环】直到与之花色相同的牌进入弃牌堆。
  - 引用：实现 4 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×2）；登记：否
- 文本一致性：一致

### 凤燎（pangtong_shen_fengliao）

- 神庞统（pangtong_shen） · `pangtong_shen_fengliao`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，转换技，当你使用牌指定一名角色为唯一目标后，阳：你令其摸一张牌；阴：你对其造成1点火焰伤害。
  - 引用：实现 4 处（`src/engine/conversion-skill.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×2）；登记：否
- 文本一致性：一致

### 鹍浴（pangtong_shen_kunyu）

- 神庞统（pangtong_shen） · `pangtong_shen_kunyu`（锁定技（locked）；濒死时（on_dying））
  - 权威描述：锁定技，①你的体力上限始终为1；②当你濒死求桃结束后，若你未脱离濒死状态，你随机将牌堆或弃牌堆中一张火属性伤害牌永久移出游戏，将体力值调整至1点。
  - 引用：实现 4 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【武将攻略】神庞统 鸾锁、凤燎、鹍浴解析（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=1881414)
- [2] [限时体验：神庞统技能要点（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=1806900)
- [3] [1体力绝活：神庞统实战定位（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=1881449)
- [4] [神不死鸟：神庞统鸾锁与鹍浴机制（站点：哔哩哔哩专栏）](https://www.bilibili.com/opus/1027072297068920855)

### 鸾锁

- 回合开始时，本回合所有角色均不能弃置手牌；其手牌视为【铁索连环】，直到一张与其花色相同的牌进入弃牌堆。（来源：[1]）
- **转化优先级**：手牌被视为铁索，优先配合火焰伤害牌传导；某花色牌进弃牌堆后，该花色手牌脱离连环状态，出手前先看场上花色。（来源：[1]）
- **代价取舍**：本回合所有人不能弃手牌，自己与队友也无法弃牌调整手牌；摸到的废牌无法靠弃牌阶段消化，注意手牌上限，别为连人硬留废牌。（来源：[1]）
- 鸾锁在回合开始时结算，本回合内所有角色手牌都不能弃；敌方被迫留手牌，但队友也无法弃牌腾空间，出牌前先算清队友手牌上限。（来源：[2]）
- 凤燎阳状态给队友摸牌，可配合补牌联动；阴状态火伤1点，配合鸾锁传导可放大全场火焰伤害。（来源：[3]）
- 鸾锁把全场手牌当铁索，是火焰伤害体系的发动机；自身手牌也不能弃，留牌以闪、桃、无懈和火属性牌为主。（来源：[4]）

### 凤燎

- 锁定技，转换技；你使用牌指定唯一目标后，阳：其摸一张牌；阴：对其造成1点火焰伤害。（来源：[1]）
- **补牌分配**：阳状态队友被指定时摸牌，阴状态指定敌方打火伤；阴阳轮换，先把阳状态用来给核心队友补牌，阴状态再压敌方血线。（来源：[1]）

### 鹍浴

- 体力上限始终为1；进入濒死状态，求桃结束后未脱离濒死，则随机将牌堆/弃牌堆中一张火属性伤害牌永久移出游戏，体力调至1点复活。（来源：[1]）
- 1血上限意味着鹍浴是复活底牌而非常态保命；场上火属性伤害牌越多，复活时可被移除的牌池越厚。（来源：[3]）
- 鹍浴复活依赖火属性伤害牌被永久移出；复活后回到1血，依旧是脆皮，复活后优先求防而非续打。（来源：[4]）

### 其他要点

- 手牌连环状态随同花色牌进弃牌堆解除；火焰伤害传导只在连环状态下生效，尽量在对方还没解除连环时出火杀。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（神庞统）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **机制 · 鸾锁**（神庞统）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 鸾锁**（神庞统）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **联动 · 鸾锁**（神庞统）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **结算 · 鸾锁**（神庞统）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 鸾锁**（神庞统）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 凤燎**（神庞统）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **机制 · 鹍浴**（神庞统）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **回复 · 鹍浴**（神庞统）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=pangtong_shen
```
