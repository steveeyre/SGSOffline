---
schema: 3
id: zhongyan_zu
name: 族钟琰
status: auto-draft
sourceHash: 54f9e4f7669733dd1a3488f3a967978b1ac53f6149ef9b5c793f3004aef3cf87
---

# 族钟琰（zhongyan_zu）

## 形态详情

- 技能组：族钟琰（zhongyan_zu）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：15（变体（族））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`54f9e4f76697`
- 同族其他技能组（技能组不同，不合并）：[钟琰（zhongyan）](../generals/zhongyan.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族钟琰（zhongyan_zu） | 3 / female / wei | `brawl` | 控制 / 影响手牌 | 观骨、啸咏、保族 | auto-draft |

### 族钟琰（zhongyan_zu）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：族（基武将：钟琰（zhongyan））
- 技能：观骨（`zhongyan_zu_guangu`）、啸咏（`zhongyan_zu_xiaoyong`）、保族（`zhongyan_zu_baozu`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhongyan_zu.json`。

## 技能组与差异

### 观骨（zhongyan_zu_guangu）

- 族钟琰（zhongyan_zu） · `zhongyan_zu_guangu`（被动技（passive）；出牌阶段（主动）（active））
  - 权威描述：转换技，出牌阶段限一次，阳：你可以观看牌堆顶的至多四张牌；阴：你可以观看一名角色的至多四张手牌。然后你可以使用其中一张牌。
  - 引用：实现 3 处（`src/engine/game-actions/zhongyan-zu-skills.ts`×2、`src/engine/conversion-skill.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×3、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zhongyan-zu.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 啸咏（zhongyan_zu_xiaoyong）

- 族钟琰（zhongyan_zu） · `zhongyan_zu_xiaoyong`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你于回合内首次使用牌名字数为X的牌时（X为上次发动“观骨”时观看的牌数），“观骨”视为未发动过。
  - 引用：实现 1 处（`src/engine/game-actions/zhongyan-zu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-zhongyan-zu.ts`×1）；登记：否
- 文本一致性：一致

### 保族（zhongyan_zu_baozu）

- 族钟琰（zhongyan_zu） · `zhongyan_zu_baozu`（限定技（limited）；濒死时（on_dying））
  - 权威描述：限定技，当一名同族角色进入濒死状态时，你可以令其横置并回复1点体力。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zhongyan-zu.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【武将攻略】族钟琰（站点：TapTap）](https://www.taptap.cn/moment/461430830196067622)
- [2] [族钟琰一个被遗忘的一姐（站点：三国杀官方社区）](https://club.sanguosha.com/thread-2453194-1-1.html)

### 观骨

- 转换技，出牌阶段限一次。阳：观看牌堆顶的至多四张牌；阴：观看一名角色的至多四张手牌；看完后可以使用其中一张牌。（来源：[1]）
- 优先通过1字、4字牌凑上次观骨观看的张数来刷新观骨；先看手里有几字数的牌，再决定观骨看几张；每个字数的“首次”本回合只触发一次，判定阶段无懈等用牌也会占用首次，注意断节奏。（来源：[1]）
- 啸咏刷新条件是本回合内第一次用X字牌且X等于上次观骨看牌数；用完一个字数的首次后不能重复刷。（来源：[2]）

### 其他要点

- 阴态看别人手牌时，对方手牌不足不能超过其手牌数量；也可以观看自己的手牌，用自己的牌出杀不计普通出杀次数，可借此一回合多杀。（来源：[1]）
- 阳态看牌堆顶用掉一张后，剩余牌按原顺序置顶，通常只取牌不改变牌堆顺序，也可用掉牌堆顶一张来控下家判定。（来源：[1]）

### 牌名字数参考

- 杀、桃、闪、酒为1字；决斗、火攻、闪电、借刀为2字；多数装备为3字；过河拆桥、无中生有、顺手牵羊等为4字。（来源：[2]）

### 保族

- 限定技，当一名同族角色进入濒死状态时，令其横置并回复1点体力。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族钟琰）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 观骨**（族钟琰）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 观骨**（族钟琰）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 啸咏**（族钟琰）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 啸咏**（族钟琰）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 啸咏**（族钟琰）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 保族**（族钟琰）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 保族**（族钟琰）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 保族**（族钟琰）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **联动 · 保族**（族钟琰）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **回复 · 保族**（族钟琰）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhongyan_zu
```
