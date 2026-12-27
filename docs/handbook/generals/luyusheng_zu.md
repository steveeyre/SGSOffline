---
schema: 3
id: luyusheng_zu
name: 族陆郁生
status: auto-draft
sourceHash: 8b7bed66e0ab90ba2a58376956d4a0a71e45c5faac6baf8b37d132ed7eb694fc
---

# 族陆郁生（luyusheng_zu）

## 形态详情

- 技能组：族陆郁生（luyusheng_zu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：15（变体（族）；长文本技能：坚白）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`8b7bed66e0ab`
- 同族其他技能组（技能组不同，不合并）：[陆郁生（luyusheng）](../generals/luyusheng.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族陆郁生（luyusheng_zu） | 3 / female / wu | `brawl` | 牌差 / 多摸牌 | 拾昔、坚白、泽烈 | auto-draft |

### 族陆郁生（luyusheng_zu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：族（基武将：陆郁生（luyusheng））
- 副标签：给牌
- 技能：拾昔（`luyusheng_zu_shixi`）、坚白（`luyusheng_zu_jianbai`）、泽烈（`lu_zu_zelie`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/luyusheng_zu.json`。

## 技能组与差异

### 拾昔（luyusheng_zu_shixi）

- 族陆郁生（luyusheng_zu） · `luyusheng_zu_shixi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每局游戏每个花色限一次，当你使用一个花色的单目标普通锦囊牌时，你记录此牌的牌名与花色。当你需要使用记录的牌时，你可以将你手中所有对应花色的牌置入弃牌堆，然后视为使用此牌。
  - 引用：实现 6 处（`src/engine/game-actions/skill-resolve.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/expansion-cards.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_legal-check.ts`×2、`checks/engine/_checks-spec-optional-50.ts`×1）；登记：是
- 文本一致性：一致

### 坚白（luyusheng_zu_jianbai）

- 族陆郁生（luyusheng_zu） · `luyusheng_zu_jianbai`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，每回合每种类别限一次，当你使用一种类别的牌后，你保留手中一个已有花色的所有牌并重铸其余牌。每回合结束时，若你本回合发动过此技能，你交给一名其他角色一张牌并摸X张牌（X为此牌本回合被保留的次数）。
  - 引用：实现 6 处（`src/engine/game-actions/expansion-cards.ts`×3、`src/engine/game-actions/options.ts`×1、`src/engine/game-actions/respond-common.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-1b.ts`×1）；登记：否
- 文本一致性：一致

### 泽烈（lu_zu_zelie）

- 族陆郁生（luyusheng_zu） · `lu_zu_zelie`（被动技（passive）；on_lose_equip）
  - 权威描述：当同族角色失去其场上最后一张牌后，你可以令一名角色本回合下一次摸牌/弃牌后，其再摸一张牌/弃一张牌。
  - 引用：实现 2 处（`src/engine/game-actions/responses/card-advantage.ts`×1、`src/engine/game-actions/skill-core.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-28.ts`×2、`checks/engine/_checks-zero-assert.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [族陆郁生技能解析：极致的左右互搏（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mobile=no&mod=viewthread&tid=2141160)
- [2] [族陆郁生技能解析（站点：高手游）](https://www.gaoshouyou.com/zhuanqu/966010.html)

### 拾昔

- 每局每个花色限一次，使用一个花色的单目标普通锦囊牌时记录牌名与花色；需要使用记录牌时，把手中所有对应花色的牌置入弃牌堆，视为使用此牌。（来源：[1]）
- 拾昔转化要付出该花色全部手牌，手牌三张及以上不建议硬印无中/顺手，避免亏牌断防。（来源：[1]）
- 拾昔记录的是首次使用的花色单目标锦囊，开局第一张锦囊决定标记方向，先想好要留哪类优质锦囊再出牌。（来源：[2]）

### 转化优先级

- 优先标记顺手牵羊、无中生有这类优质单目标锦囊；南蛮、万箭、五谷、铁索为多目标锦囊，无法记录。（来源：[1]）

### 坚白

- 锁定技，每回合每种类别限一次，使用一种类别的牌后保留手中一个已有花色的所有牌并重铸其余牌；回合结束时交给一名其他角色一张牌并摸X张牌（X为该牌本回合被保留的次数）。（来源：[1]）
- 坚白一回合最多三次重铸机会，第一次重铸往往目的性不强；重铸找优质锦囊时，保留牌数最少的花色提高补摸牌数。（来源：[2]）

### 坚白给牌目标

- 锁定技必须给，优先把牌交给缺牌队友；保留牌数更少的花色更容易实现大过牌，摸牌数随保留次数增加。（来源：[1]）

### 泽烈

- 同族角色失去场上最后一张牌后，令一名角色本回合下一次摸牌/弃牌后再摸一张/弃一张；补牌优先给连营型同族队友。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族陆郁生）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 拾昔**（族陆郁生）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 拾昔**（族陆郁生）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 拾昔**（族陆郁生）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 拾昔**（族陆郁生）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 坚白**（族陆郁生）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 坚白**（族陆郁生）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 坚白**（族陆郁生）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 泽烈**（族陆郁生）：触发时机 on_lose_equip：确认触发条件与是否值得发动，别错过响应窗口。
- **复用 · 泽烈**（族陆郁生）：与 族陆康、族陆景 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luyusheng_zu
```
