---
schema: 3
id: menghuo
name: 孟获
status: auto-draft
sourceHash: b271e135fcfc0b987019137bfc47b3c7dceec635777d000c74840221bc87f287
---

# 孟获（menghuo）

## 形态详情

- 技能组：孟获（menghuo）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：2
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`b271e135fcfc`
- 同族其他技能组（技能组不同，不合并）：[谋孟获（menghuo_mou）](../generals/menghuo_mou.md)、[SP孟获（menghuo_sp）](../generals/menghuo_sp.md)、[界孟获（menghuo_jie）](../generals/menghuo_jie.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孟获（menghuo） | 4 / male / qun | `brawl` | 牌差 / 多摸牌 | 蛮王 | auto-draft |

### 孟获（menghuo）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：蛮王（`menghuo_manwang`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/menghuo.json`。

## 技能组与差异

### 蛮王（menghuo_manwang）

- 孟获（menghuo） · `menghuo_manwang`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以将X张牌置于你的武将牌上，称为“蛮”，并依次执行前X项：1.获得技能“叛侵”；2.摸一张牌；3.回复1点体力；4.摸两张牌并失去技能“叛侵”。
  - 引用：实现 1 处（`src/engine/game-actions/zhongyan-zu-skills.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/repo/_selectors-check.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【OL】群孟获武将攻略—南中蛮王（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?filter=digest&mod=viewthread&orderby=lastpost&tid=1131973)
- [2] [三国杀：OL武将——SP孟获攻略，看完包会！（站点：哔哩哔哩）](https://www.bilibili.com/opus/828056625105338386)
- [3] [【SCL升降级】群孟获武将介绍（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?authorid=1595370&mobile=no&mod=viewthread&tid=1303251)

### 蛮王发动时机

- 出牌阶段将X张牌置于武将牌上称为蛮，依次执行前X项：1获得叛侵；2摸一张牌；3回复1点体力；4摸两张牌并失去叛侵。项目串联：弃4张四项全发动，弃3张发动前三项，弃2张发动前两项。（来源：[1]）

### 蛮王

- **补牌分配**：项2是两牌换一牌的制衡，项3回血、项4摸两牌；血线稳时走摸牌项，残血走回复项；弃牌不仅可弃手牌，也可弃装备区牌，但注意牌差为负、牌越用越少，别一次掏空。（来源：[1]）
- 即使蛮王后续项被移除，只要弃牌仍能重新获得叛侵，保底每回合有手牌即可开南蛮；项2制衡两换一偏亏，手牌充裕时再用，残血优先项3回血。（来源：[3]）

### 节奏选择

- 觉醒流攒牌让叛侵目标数≥转化牌数以移除末项；稳健流靠低弃牌数摸牌回血，残局再堆牌开南蛮入侵。（来源：[1]）

### 蛮王选项串联不可拆分

- 直接弃4张就是回1血摸3张且不能再放大象；弃3张发动获叛侵、摸一、回一；弃2张只发动获叛侵与摸一，按当回合缺牌还是缺血决定弃几张。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孟获）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 蛮王**（孟获）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **回复 · 蛮王**（孟获）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=menghuo
```
