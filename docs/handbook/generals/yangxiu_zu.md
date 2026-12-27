---
schema: 3
id: yangxiu_zu
name: 族杨修
status: auto-draft
sourceHash: 86337a8699d424689f4922b0ed3fab1fc90fa2b1374bc5427f9137f37c9dc71c
---

# 族杨修（yangxiu_zu）

## 形态详情

- 技能组：族杨修（yangxiu_zu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：15（变体（族）；长文本技能：捷悟）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`86337a8699d4`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族杨修（yangxiu_zu） | 3 / male / wei | `brawl` | 牌差 / 多摸牌 | 捷悟、高视、去惑 | auto-draft |

### 族杨修（yangxiu_zu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 技能：捷悟（`yangxiu_zu_jiewu`）、高视（`yangxiu_zu_gaoshi`）、去惑（`yang_zu_quhuo`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/yangxiu_zu.json`。

## 技能组与差异

### 捷悟（yangxiu_zu_jiewu）

- 族杨修（yangxiu_zu） · `yangxiu_zu_jiewu`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以令一名角色的手牌于本阶段始终对你可见，然后你可以于本阶段使用牌指定其他角色为目标后展示该角色的一张手牌。若两张牌花色相同/此牌于本回合以此法被展示过，你摸一张牌/将你与其之中手牌较多的角色的一张手牌置于牌堆顶。
  - 引用：实现 4 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/expansion-cards.ts`×1）；AI 6 处（`src/engine/local-ai-play.ts`×5、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-3.ts`×1、`checks/engine/_legal-check.ts`×1）；登记：是
- 文本一致性：一致

### 高视（yangxiu_zu_gaoshi）

- 族杨修（yangxiu_zu） · `yangxiu_zu_gaoshi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以亮出牌堆顶的一张牌并重复此流程直到亮出了你于本回合使用过的牌或X张牌（X为你本回合发动“捷悟”的次数），然后你可以使用其中的任意张牌。若你使用了所有亮出的牌，你摸两张牌。
  - 引用：实现 5 处（`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-3.ts`×1）；登记：否
- 文本一致性：一致

### 去惑（yang_zu_quhuo）

- 族杨修（yangxiu_zu） · `yang_zu_quhuo`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当你每回合第一次不因使用、打出或弃置而失去手牌中的【酒】或装备牌后，你可以令一名同族角色回复1点体力。
  - 引用：实现 2 处（`src/engine/game-actions/responses/support.ts`×1、`src/engine/game-actions/skill-core.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-19.ts`×2、`checks/engine/_checks-zero-assert.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【族杨修武将攻略】弃之如可惜，食之无所得（站点：小米游戏中心）](https://game.xiaomi.com/viewpoint/1624366642_1750817686855_13)
- [2] [三国杀OL互通版 族杨修武将攻略（站点：九游手机游戏）](https://www.9game.cn/sgs/11223277.html)
- [3] [【清议】攻心控顶的时尚扭将——族杨修技能解析（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?action=printable&mobile=no&mod=viewthread&tid=1872375)

### 捷悟判定与控顶

- 出牌阶段开始时令一名角色手牌本阶段对你可见；使用牌指定其他角色为目标后，展示该角色一张手牌：两张花色相同则摸一张牌，此牌本回合已被展示过则把你与其之中手牌较多者的一张手牌置于牌堆顶；靠重复展示同花色牌控顶过牌。（来源：[1]）

### 捷悟补牌分配

- 目标角色可包括自己以外的任意角色；对自己使用牌（吃桃、挂装备）不触发捷悟，摸牌收益来自指定目标后的花色比对，先挂对有手牌可展示的目标。（来源：[1]）

### 高视补牌分配

- 结束阶段亮出牌堆顶的牌，直到亮出本回合使用过的牌名，或亮出X张（X为本回合捷悟发动次数）；可使用其中任意张牌，若用掉全部亮出的牌则摸两张牌；亮出的牌尽量用完以吃满摸牌收益。（来源：[1]）

### 去惑代价取舍

- 每回合首次不因使用、打出或弃置而失去手牌中的酒或装备牌后，可令一名同族角色回1点体力；每回合只触发一次，先把酒/装备交给同族或借技能流失以触发回血，第二次再失酒/装备不再回血。（来源：[1]）

### 捷悟

- 捷悟触发时机在指定目标后；秦宓谏征、羊徽瑜慈威、程昱设伏等指定目标时技能不触发，同顺位技能按座次逆时针结算；查看捷悟标记可点开该角色手牌核对展示过的牌。（来源：[2]）
- 捷悟花色相同摸牌、已展示过则置顶手牌；高视结束阶段翻牌堆，牌名命中或凑够捷悟次数即停，用完全部亮出牌摸两张；控顶与过牌围绕出牌阶段的目标指定节奏展开。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族杨修）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 捷悟**（族杨修）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 捷悟**（族杨修）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 高视**（族杨修）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 去惑**（族杨修）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 去惑**（族杨修）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 去惑**（族杨修）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **回复 · 去惑**（族杨修）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **复用 · 去惑**（族杨修）：与 族杨众 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yangxiu_zu
```
