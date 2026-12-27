---
schema: 3
id: sunchen_shi
name: 势孙綝
status: auto-draft
sourceHash: 67d979c1a1f052f6d01ca0255e5284d9e99cbd7a195bf4360f422f5382e3de2f
---

# 势孙綝（sunchen_shi）

## 形态详情

- 技能组：势孙綝（sunchen_shi）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：11（变体（势）；长文本技能：戮连）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`67d979c1a1f0`
- 同族其他技能组（技能组不同，不合并）：[孙綝（sunchen）](../generals/sunchen.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 势孙綝（sunchen_shi） | 4 / male / wu | `brawl` | 直伤 / 技能直伤 | 逆固、戮连 | auto-draft |

### 势孙綝（sunchen_shi）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：势（基武将：孙綝（sunchen））
- 技能：逆固（`sunchen_shi_nigu`）、戮连（`sunchen_shi_lulian`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/sunchen_shi.json`。

## 技能组与差异

### 逆固（sunchen_shi_nigu）

- 势孙綝（sunchen_shi） · `sunchen_shi_nigu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置若干张花色不同的牌，令攻击范围内的所有角色同时选择是否交给你一张牌，然后你本回合下X次造成的伤害+1（X为以此法选择不交给你牌的角色数）。
  - 引用：实现 7 处（`src/engine/game-actions/skill-resolve.ts`×5、`src/engine/game-actions/responses/direct-damage.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 7 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-nigu.ts`×6、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai.ts`×1 等 4 个文件）；登记：是
- 文本一致性：一致

### 戮连（sunchen_shi_lulian）

- 势孙綝（sunchen_shi） · `sunchen_shi_lulian`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你使用手牌中某种类别的最后一张牌结算完成后，若其中有目标角色：【体力值小于等于你】令此牌指定的所有目标角色进入连环状态；【装备区牌数小于等于你】你摸一张牌。乘势：对一名不为体力值最小的角色造成1点火焰伤害。
  - 引用：实现 3 处（`src/engine/game-actions/expansion-cards.ts`×2、`src/engine/game-actions/responses/direct-damage.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-1b.ts`×3、`checks/engine/_checks-skills-4b.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [势孙綝斗地主训导笔记：逆固戮连乘势细节（站点：三国杀咸话）](https://xhgame.sanguosha.cn/detail.html?id=13155599)
- [2] [势孙綝机制评析：逆固压牌与戮连环环传导（站点：三国杀咸话）](https://xhgame.sanguosha.cn/detail.html?id=13450413)

### 逆固

- 出牌阶段限一次，弃置若干张花色不同的牌，令攻击范围内的所有角色同时选择是否交给你一张牌；然后本回合下 X 次造成的伤害 +1（X 为选择不交牌的角色数）。（来源：[1]）
- 逆固压力要等有武器、攻击范围到位后才真正体现；牌序上不要急着挂装备，先算清基本牌、锦囊牌、装备牌分别什么时候打完。（来源：[2]）

### 给牌目标

- 不交牌的人越多加伤次数越多；逆固拿到的牌按需使用，自己至少留防御牌，不要为收牌掏空手牌。（来源：[1]）

### 发动时机

- 通常先用拆顺干扰对面手牌后再逆固，加伤价值更高；若被无懈或借刀卡住、又不能通过锦囊触发乘势，再先逆固；有可乘势的关键牌可藏一手，先出几张牌后再逆固骗对面交加伤。（来源：[1]）

### 戮连

- 使用手牌中某种类别的最后一张牌结算完成后，若有目标角色——体力值小于等于你，此牌指定的所有目标进入连环状态；装备区牌数小于等于你，你摸一张牌；乘势：对一名不为体力值最小的角色造成 1 点火焰伤害。（来源：[1]）
- 戮连触发时机卡在某类别最后一张手牌；先看攻击范围与自身横置状态，残局无桃时先解除自身铁索，需要传导火烧时再保留横置。（来源：[2]）

### 补牌分配

- 戮连摸到的牌优先续爆输出；提前上装备保证装备数不低于对面，保住摸牌；乘势不能砸全场体力最小者，残局注意别把火伤砸到自己。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（势孙綝）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 逆固**（势孙綝）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 逆固**（势孙綝）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 逆固**（势孙綝）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 逆固**（势孙綝）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 逆固**（势孙綝）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 戮连**（势孙綝）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunchen_shi
```
