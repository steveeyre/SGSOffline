---
schema: 3
id: wangji
name: 王基 / 界王基
status: auto-draft
sourceHash: d249ce08896109b9f1ec5fedc8040f1e09d42890f31e1132f75758af50b35ee4
guideCovers: ["形态差异","代价取舍·奇制","补牌分配·奇制","代价取舍·进趋","补牌分配·进趋"]
---

# 王基 / 界王基（wangji）

## 形态详情

- 技能组：王基（wangji）、界王基（wangji_jie）
- 定位：牌差 / 利用废牌
- 合并形态数：2
- 审校优先级：7（变体（界））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：9 条操作逻辑
- 本文件源哈希：`d249ce088961`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 王基（wangji） | 3 / male / wei | `balance_ext` | 牌差 / 利用废牌 | 奇制、进趋 | auto-draft |
| 界王基（wangji_jie） | 3 / male / wei | `brawl` | 牌差 / 利用废牌 | 奇制、进趋 | auto-draft |

### 王基（wangji）

- 变体关系：无
- 副标签：额外摸牌
- 技能：奇制（`wangji_qizhi`）、进趋（`wangji_jinqu`）

### 界王基（wangji_jie）

- 变体关系：界（基武将：王基（wangji））
- 副标签：额外摸牌
- 技能：奇制（`wangji_jie_qizhi`）、进趋（`wangji_jie_jinqu`）

## 技能组与差异

### 奇制（wangji_qizhi）

- 界王基（wangji_jie） · `wangji_jie_qizhi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用牌指定目标后，你可以令你与一名非目标角色依次弃置一张牌，然后各摸一张牌。
  - 引用：实现 11 处（`src/engine/game-actions/card-play.ts`×3、`src/engine/game-actions/wangji-jie-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×2 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-wangji-jie.ts`×5、`checks/engine/_checks-spec-optional-17.ts`×2、`checks/engine/_checks-spec-optional-41.ts`×2 等 4 个文件）；登记：否
- 王基（wangji） · `wangji_qizhi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你于回合内使用一张非装备牌指定目标后，你可以弃置不是此牌目标的一名角色的一张牌，然后该角色摸一张牌。
  - 引用：实现 5 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-spec-optional-41.ts`×2、`checks/engine/_checks-wangji-jie.ts`×2、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

### 进趋（wangji_jinqu）

- 界王基（wangji_jie） · `wangji_jie_jinqu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以选择一名本回合弃置过非伤害牌的其他角色，对其依次使用弃牌堆中本回合弃置的伤害牌；否则你摸等同这些牌数张牌。
  - 引用：实现 11 处（`src/engine/game-actions/wangji-jie-skills.ts`×4、`src/engine/turn-end-phase.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-spec-optional-4.ts`×1、`checks/engine/_checks-spec-optional-5.ts`×1 等 5 个文件）；登记：是
- 王基（wangji） · `wangji_jinqu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以摸两张牌，然后将手牌弃置至X张（X为你本回合发动“奇制”的次数）。
  - 引用：实现 6 处（`src/engine/turn-end-phase.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm-cases.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-4.ts`×1、`checks/engine/_skill-confirm-policy.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【核心团攻略】吴懿可以在此地——王基（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=1443555)
- [2] [界王基简单版本玩法：奇制与进趋循环（站点：三国杀咸话）](https://xhgame.sanguosha.cn/club/detail.html?id=12810713)
- [3] [奇制/界王基 技能版本收录（站点：哔哩哔哩游戏Wiki）](https://wiki.biligame.com/msgs/%E5%A5%87%E5%88%B6/%E7%95%8C%E7%8E%8B%E5%9F%BA)

### 奇制

- **形态差异**：王基原版奇制为回合内使用一张非装备牌指定目标后，弃置不是此牌目标的一名角色一张牌，然后该角色摸一张；界王基奇制为使用牌指定目标后，令你与一名非目标角色依次弃置一张牌，然后各摸一张。进趋两形态不同：原版结束阶段摸两张牌，然后弃至X张（X为本回合发动奇制的次数）；界版结束阶段选一名本回合弃置过非伤害牌的其他角色，对其依次使用弃牌堆中本回合弃置的伤害牌，否则摸等同这些牌数的牌。（来源：[1]）
- **代价取舍**：奇制以拆对方或自己一张牌换摸一张；选队友是帮其换牌，选对面是破最后的闪桃；回合外用闪不能触发奇制，回合内用桃可以；手里只有杀时奇制收益有限，优先靠锦囊牌循环。（来源：[1]）
- **补牌分配**：被弃牌的角色随后摸一张；原版弃自己的牌换牌最稳，界版自己与非目标角色各弃一张再各摸一张，注意自己手牌也会被消耗。（来源：[1]）
- 奇制可弃手牌或装备区的牌，不能弃判定区的牌；靠回合内用牌→奇制拆换牌的循环运营牌差，回合外无防御，3血要留闪桃兜底。（来源：[2]）
- 区分王基与界王基两套奇制：原版只弃非目标角色的牌并让其摸一张，界版加入自己一起依次弃牌再各摸一张；进趋按当前形态文本执行，不要套用蓄力点等其他版本的说法。（来源：[3]）

### 进趋

- **代价取舍**：原版进趋理想是稳定闭月2牌，但极度依赖回合内奇制次数；一般摸牌后最多弃3张可接受，再弃更多回合外防御不足；不要一轮奇制多次把后续几轮打空。（来源：[1]）
- **补牌分配**：原版进趋结束阶段摸两张后按奇制次数留牌；界版优先找本回合弃置过非伤害牌的目标，把弃牌堆本回合的伤害牌依次打出去，没有这样的目标才摸牌兜底。（来源：[1]）
- 进趋补牌节奏与奇制发动次数挂钩：奇制次数越多，回合末能保留的手牌越多；一轮爆发后注意留牌，避免后续回合变成白板。（来源：[2]）
- **补充研判（AI 口径·原版进趋）**：按本回合奇制次数 X 决定是否发动：X=0 摸完全弃，不发动；摸牌后弃牌数超过 3 张不发动（回合外防御不足）；残血（1 点）时要留 ≥2 张兜底，X 不足则不发动；弃牌阶段优先扣最不值钱的牌，留住闪/桃。

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（王基、界王基）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 奇制**（王基、界王基）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 奇制**（王基、界王基）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 进趋**（王基、界王基）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 进趋**（王基、界王基）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangji
```
