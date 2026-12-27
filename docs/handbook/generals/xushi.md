---
schema: 3
id: xushi
name: 徐氏
status: auto-draft
sourceHash: 8ebaf285b2784233b78cf16b7ccf913cf0f427a849263e5ba68b2c9b913dd4f0
---

# 徐氏（xushi）

## 形态详情

- 技能组：徐氏（xushi）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`8ebaf285b278`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 徐氏（xushi） | 3 / female / wu | `brawl` | 辅助 / 条件补牌 | 问卦、伏诛 | auto-draft |

### 徐氏（xushi）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：无
- 技能：问卦（`xushi_wengua`）、伏诛（`xushi_fuzhu`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xushi.json`。

## 技能组与差异

### 问卦（xushi_wengua）

- 徐氏（xushi） · `xushi_wengua`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：每名角色的出牌阶段限一次，其可以交给你一张牌，然后你可以将此牌置于牌堆顶或牌堆底，你（若其不为你，改为你与其）从另一端摸一张牌。
  - 引用：实现 6 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-hand.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 伏诛（xushi_fuzhu）

- 徐氏（xushi） · `xushi_fuzhu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：一名男性角色的结束阶段，若牌堆剩余牌数不大于你体力值的十倍，你可以对其依次使用牌堆中所有的【杀】（至多为游戏人数），然后洗牌。
  - 引用：实现 6 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-phase.ts`×3、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [徐氏武将技能介绍：问卦与伏诛（站点：三国杀OL官网）](https://www.sanguosha.cn/pc/hero-detail-227.html)
- [2] [军八徐氏攻略：问卦控牌与伏诛时机（站点：搜狐）](https://www.sohu.com/a/279632879_100160531)

### 问卦

- 每名角色出牌阶段限一次，其可交给你一张牌，你可将此牌置于牌堆顶或牌堆底；你（若其不为你，则改为你与其）从牌堆另一端摸一张牌。（来源：[1]）
- **给牌目标**：队友出牌阶段主动交牌给你，由你决定顶/底；你自己交牌给自己时，自己从另一端摸牌。（来源：[1]）
- **判定与控顶**：想让即将判定的角色拿到指定牌就把牌置牌堆顶，想隐藏信息或留到后面就置底；置顶后留意后续判定顺序，别让对手摸到。（来源：[1]）

### 伏诛

- 男性角色结束阶段，若牌堆剩余牌不超过你体力值十倍，你对其依次使用牌堆中的所有杀（至多游戏人数张），然后洗牌。（来源：[1]）

### 伏诛条件苛刻

- 牌堆剩余牌数≤体力值×10才触发；3血将，平时靠问卦过牌辅助，残局牌堆变薄时留意伏诛斩杀窗口。（来源：[1]）

### 问卦是双向过牌

- 队友交牌你控堆顶底，双方各摸一张；配合需要判定的队友（八卦、铁骑等）把好牌置顶，配合乐不思蜀/兵粮的对手把坏牌置顶。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（徐氏）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 问卦**（徐氏）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **次数 · 问卦**（徐氏）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 伏诛**（徐氏）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xushi
```
