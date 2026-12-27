---
schema: 3
id: liujinliupei
name: 刘衿刘佩
status: auto-draft
sourceHash: 89ca884e67b29f777e86cd954e1c9183ef9ccf4d4ea892333d6ac05a872323bb
---

# 刘衿刘佩（liujinliupei）

## 形态详情

- 技能组：刘衿刘佩（liujinliupei）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：8
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`89ca884e67b2`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 刘衿刘佩（liujinliupei） | 3 / female / wu | `brawl` | 牌差 / 多摸牌 | 契心、纠思 | auto-draft |

### 刘衿刘佩（liujinliupei）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：无
- 技能：契心（`liujinliupei_qixin`）、纠思（`liujinliupei_jiusi`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/liujinliupei.json`。

## 技能组与差异

### 契心（liujinliupei_qixin）

- 刘衿刘佩（liujinliupei） · `liujinliupei_qixin`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每回合限两次，当你不因此技能而使用一张基本牌/一次性摸两张牌时，你可以摸两张牌/使用一张基本牌。
  - 引用：实现 7 处（`src/engine/game-actions/liujinliupei-skills.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-4b.ts`×1、`checks/engine/_skill-confirm-policy.ts`×1）；登记：否
- 文本一致性：一致

### 纠思（liujinliupei_jiusi）

- 刘衿刘佩（liujinliupei） · `liujinliupei_jiusi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每回合限一次，你可以翻面，视为使用一张基本牌。
  - 引用：实现 2 处（`src/engine/game-actions/liujinliupei-skills.ts`×2）；AI 4 处（`src/engine/local-ai-play-tail.ts`×3、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-30.ts`×1、`checks/engine/_checks-skills-4b.ts`×1）；登记：是
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【武将刘衿刘佩】新祈福还不错（契心/纠思使用方法）（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=1908335)
- [2] [【武将刘衿刘佩】又一个历史角落的无名小卒（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=1930718)
- [3] [十周年新武将威董卓、胡遵等制图速递（刘衿刘佩·契心/纠思）（站点：哔哩哔哩）](https://www.bilibili.com/opus/1051954090612883463)

### 契心每回合限两次

- 不因此技能而使用一张基本牌后，可以摸两张牌；不因此技能而一次性摸两张牌后，可以使用一张基本牌；两种效果共用这两次次数。（来源：[1]）

### 契心

- 契心只认“摸两张牌”这个摸牌动作，别人给两张牌、获得两张牌不触发；配合能让自己摸两张的武将收益最大；回合外用闪抵杀、用桃救人后也能摸两张，留好基本牌做触发素材。（来源：[1]）
- 契心回合内可用摸牌阶段摸两张牌后多杀一刀，或用酒、杀、桃之后摸两张；回合外闪、桃用过后同样能摸两张，留牌时兼顾基本牌素材与回合外防御。（来源：[2]）
- 契心使用一张基本牌的效果不是视为使用，多数情况下手里要有基本牌；翻面由纠思兜底时，先确认翻面后能否靠契心补回手牌。（来源：[2]）

### 纠思使用时机

- 每回合限一次，需要使用基本牌时翻面视为使用一张基本牌；可救队友或自己补桃、补酒，翻面副作用可被契心再用基本牌触发补牌抵消；南蛮入侵、万箭齐发、决斗中不能用纠思出杀、闪。（来源：[1]）

### 纠思转化优先级

- 翻面视为使用哪种基本牌按场面缺口选；纠思触发的使用基本牌可再触发契心摸两张，形成翻面补牌循环；手牌充足时不要浪费翻面机会。（来源：[1]）

### 纠思

- 纠思每回合限一次，翻面视为使用此基本牌；与能翻面摸牌的队友配合时，翻面既是代价也是补牌循环的一环，残血救人与回合外防御优先。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（刘衿刘佩）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 契心**（刘衿刘佩）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 契心**（刘衿刘佩）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 纠思**（刘衿刘佩）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 纠思**（刘衿刘佩）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 纠思**（刘衿刘佩）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **结算 · 纠思**（刘衿刘佩）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liujinliupei
```
