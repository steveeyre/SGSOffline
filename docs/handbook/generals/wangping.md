---
schema: 3
id: wangping
name: 王平
status: auto-draft
sourceHash: 772e69ce41451ca314137ac82e3147c2e53667e397f4d08b450e7873c8a69e3d
---

# 王平（wangping）

## 形态详情

- 技能组：王平（wangping）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`772e69ce4145`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 王平（wangping） | 4 / male / shu | `balance_ext`、`brawl` | 牌差 / 多摸牌 | 飞军、兵略 | auto-draft |

### 王平（wangping）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / shu
- 将池：`balance_ext`、`brawl`
- 变体关系：无
- 技能：飞军（`wangping_feijun`）、兵略（`wangping_binglue`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/wangping.json`。

## 技能组与差异

### 飞军（wangping_feijun）

- 王平（wangping） · `wangping_feijun`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可弃置任意张牌并选择一名其他角色，然后若其：1.手牌数大于你，你获得其一张牌；2.装备区里的牌数大于你，你弃置其装备区里的一张牌；3.不是此技能上次发动的目标，你摸两张牌。
  - 引用：实现 4 处（`src/engine/game-actions/zhanghe-xing-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×2）；检查 7 处（`checks/engine/_checks-skills-4b.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/repo/_selectors-check.ts`×2）；登记：是
- 文本一致性：一致

### 兵略（wangping_binglue）

- 王平（wangping） · `wangping_binglue`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：你一次性弃置恰好X张牌名相同的牌后（X为你的体力值），可对一名其他角色造成1点伤害。
  - 引用：实现 4 处（`src/engine/game-actions/zhanghe-xing-skills.ts`×3、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-4b.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [改版王平强度解析：飞军三条件独立与兵略同名牌（站点：网易订阅）](https://www.163.com/dy/article/LCHFCEDJ0546I6UX.html)
- [2] [三国杀王平技能介绍与玩法（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-detail-250.html)

### 飞军

- 出牌阶段限一次，弃任意张牌并选择一名其他角色，三个条件各自独立计算——其手牌数大于你，你获得其一张牌；装备区牌数大于你，你弃置其装备区一张牌；不是上次飞军目标，你摸两张牌。（来源：[1]）
- **代价取舍**：自己手牌或装备数要小于目标才能触发对应效果；弃牌可弃手牌或装备区牌，优先弃冗余小牌，保留闪桃。（来源：[1]）
- 飞军优先挑从未成为飞军目标的新目标，保证摸两张兵略收益；前期新目标多，后期再飞老目标牌差会缩水。（来源：[1]）
- 飞军可拆敌方装备、拿敌方手牌，也可配合己方玩装备的队友；目标选择由条件决定，出牌阶段预先留牌让敌人只能触发你想要的一项。（来源：[2]）

### 发动时机

- 出牌阶段使用，被乐不思蜀跳过回合则不能发动；发动前先想清楚本回合飞军谁、拿哪一项收益。（来源：[1]）

### 兵略

- 一次性恰好弃置与你体力值张数相同的牌名相同的牌后，可对一名其他角色造成1点伤害；凑同名牌时先盘点手里同名牌，不足数不要硬凑。（来源：[1]）

### 兵略扩大飞军收益

- 需要补牌时优先选新目标，装备区牌少的敌人更容易被下掉装备。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（王平）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 飞军**（王平）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 飞军**（王平）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 飞军**（王平）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 兵略**（王平）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 兵略**（王平）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangping
```
