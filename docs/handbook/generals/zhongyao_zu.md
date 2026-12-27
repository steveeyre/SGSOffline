---
schema: 3
id: zhongyao_zu
name: 族钟繇
status: auto-draft
sourceHash: b201eb30a8b770c3063547e22fa8c6a4ce26723052fe871416f4afca5bb510fb
---

# 族钟繇（zhongyao_zu）

## 形态详情

- 技能组：族钟繇（zhongyao_zu）
- 定位：牌差 / 利用废牌
- 合并形态数：1
- 审校优先级：16（变体（族）；长文本技能：承启；无检查引用：保族）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`b201eb30a8b7`
- 同族其他技能组（技能组不同，不合并）：[钟繇（zhongyao）](../generals/zhongyao.md)、[SP钟繇（zhongyao_sp）](../generals/zhongyao_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族钟繇（zhongyao_zu） | 3 / male / wei | `brawl` | 牌差 / 利用废牌 | 承启、诫厉、保族 | auto-draft |

### 族钟繇（zhongyao_zu）

- 定位：牌差 / 利用废牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：族（基武将：钟繇（zhongyao））
- 副标签：任意基本牌、任意锦囊牌
- 技能：承启（`zhongyao_zu_chengqi`）、诫厉（`zhongyao_zu_jieli`）、保族（`zhongyao_zu_baozu`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhongyao_zu.json`。

## 技能组与差异

### 承启（zhongyao_zu_chengqi）

- 族钟繇（zhongyao_zu） · `zhongyao_zu_chengqi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以将至少两张手牌当任意一张牌名字数不大于 X 的基本牌或普通锦囊牌使用（你本回合使用过的基本牌或普通锦囊牌除外；X 为这些牌转化前的牌名字数之和），然后当你使用此牌时，若此牌的牌名字数等于 X，你令一名角色摸一张牌。
  - 引用：实现 9 处（`src/engine/game-actions/skill-resolve.ts`×3、`src/engine/game-actions/respond-batch.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 6 个文件）；AI 5 处（`src/engine/local-ai.ts`×3、`src/engine/ai-play-skill-offers.ts`×2）；检查 8 处（`checks/engine/_checks-skills-3.ts`×3、`checks/engine/_checks-skill-text.ts`×2、`checks/engine/_legal-check.ts`×2 等 4 个文件）；登记：是
- 文本一致性：一致

### 诫厉（zhongyao_zu_jieli）

- 族钟繇（zhongyao_zu） · `zhongyao_zu_jieli`（主动技（active）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以观看一名角色的牌名字数最大的手牌，然后你可以用其中任意张牌交换牌堆顶的 Y 张牌中的等量张（Y 为你本回合使用过的牌中牌名字数的最大值）。
  - 引用：实现 4 处（`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-15.ts`×2、`checks/engine/_checks-skills-3.ts`×1）；登记：否
- 文本一致性：一致

### 保族（zhongyao_zu_baozu）

- 族钟繇（zhongyao_zu） · `zhongyao_zu_baozu`（限定技（limited）；濒死时（on_dying））
  - 权威描述：限定技，当一名同族角色进入濒死状态时，你可以令其横置并回复 1 点体力。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【族钟繇武将攻略】承启挥笔书奇策，诫厉亦有观星才（站点：三国杀官方社区）](https://club.sanguosha.com/thread-1332594-1-1.html)
- [2] [【武将攻略】承启挥笔书奇策，诫厉亦有观星才（站点：TapTap）](https://www.taptap.cn/moment/564427281892641379)

### 承启

- 将至少两张手牌当任意一张牌名字数不大于X的基本牌或普通锦囊牌使用（本回合使用过的基本牌或普通锦囊牌除外；X为这些牌转化前的牌名字数之和）；使用此牌时若牌名字数等于X，令一名角色摸一张牌。（来源：[1]）
- 只要回合内使用过牌即可触发诫厉，不一定非要发动承启；符合条件的手牌不止一张时可全部观看；交换后注意牌堆顶顺序，影响下家摸牌与延时锦囊判定。（来源：[1]）
- 承启转化的基本/锦囊为无花色虚拟牌，选目标与印牌范围按当前场次扩展包；多牌凑字数印大锦囊时，优先保证恰好等于X以摸牌收益。（来源：[2]）

### 承启印的牌必须是本回合未使用过的牌

- 本回合已用过的基本/锦囊不能再承启；凑牌名字数之和恰好等于目标牌字数时，额外给一名角色摸一牌。（来源：[1]）

### 诫厉

- 结束阶段，观看一名角色牌名字数最大的手牌，然后用其中任意张牌交换牌堆顶Y张牌中的等量张（Y为本回合使用过的牌中牌名字数的最大值）。（来源：[1]）

### 保族

- 限定技，当一名同族角色进入濒死状态时，令其横置并回复1点体力；结算顺序在进入濒死时、求桃之前；自己已处于连环状态无法发动保族。（来源：[1]）

### 诫厉在结束阶段发动

- 同族座次相同时，相同时机技能按座次逆时针结算；回合内哪怕只挂一张装备没发动承启，结束阶段照样能发动诫厉，Y取本回合所用牌的最大字数。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族钟繇）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 承启**（族钟繇）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **时机 · 诫厉**（族钟繇）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 保族**（族钟繇）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 保族**（族钟繇）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 保族**（族钟繇）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **联动 · 保族**（族钟繇）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **回复 · 保族**（族钟繇）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhongyao_zu
```
