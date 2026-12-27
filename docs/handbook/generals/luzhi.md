---
schema: 3
id: luzhi
name: 鲁芝
status: auto-draft
sourceHash: f773f593d99c66c155a262ad4a0ed5fda2ce6fea2ff355e7f3bde9e79c59bf7b
---

# 鲁芝（luzhi）

## 形态详情

- 技能组：鲁芝（luzhi）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`f773f593d99c`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 鲁芝（luzhi） | 3 / male / wei | `brawl` | 辅助 / 条件补牌 | 清忠、卫境 | auto-draft |

### 鲁芝（luzhi）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 副标签：额外摸牌、防御/肉盾
- 技能：清忠（`luzhi_qingzhong`）、卫境（`luzhi_weijing`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/luzhi.json`。

## 技能组与差异

### 清忠（luzhi_qingzhong）

- 鲁芝（luzhi） · `luzhi_qingzhong`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段开始时，你可以摸两张牌，然后本阶段结束时，你与一名全场手牌数最少的角色交换手牌。
  - 引用：实现 7 处（`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/turn-action-phase.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×1 等 5 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-ai-b.ts`×5、`checks/engine/_checks-spec-optional-26.ts`×2、`checks/engine/_checks-skills-4.ts`×1）；登记：否
- 文本一致性：一致

### 卫境（luzhi_weijing）

- 鲁芝（luzhi） · `luzhi_weijing`（被动技（passive）；on_used_as_target）
  - 权威描述：每轮限一次，当你需要使用【杀】或【闪】时，你可以视为使用一张【杀】或【闪】。
  - 引用：实现 5 处（`src/engine/game-actions/dodge-response.ts`×1、`src/engine/game-actions/duel-response.ts`×1、`src/engine/game-actions/respond-batch.ts`×1 等 5 个文件）；AI 3 处（`src/engine/ai-forecast.ts`×1、`src/engine/ai-respond-helpers.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_rule-reconcile-check.ts`×1、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [鲁芝究竟是不是名过其实：清忠与卫境打法解析（站点：网易订阅）](http://m.163.com/dy/article/J89VI7NA0546I6UX.html)
- [2] [三国杀鲁芝技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/hero-detail-246.html)

### 清忠

- 出牌阶段开始时摸两张牌，本阶段结束时与一名全场手牌数最少的角色交换手牌；发动时机在出牌阶段开始，不受兵粮寸断影响，但会被乐不思蜀跳过回合。（来源：[1]）
- 清忠额外摸牌做爆发，结束阶段换手牌最少角色的牌，可限制敌人也可辅助队友；残局人数越少，卫境的一次杀/闪价值越高。（来源：[2]）

### 清忠补牌分配

- 手里有桃、无懈等回合内消化不掉的牌时，谨慎发动清忠，避免结束阶段把好牌交给敌人资敌；队友手牌最少时换牌助队友调质量。（来源：[1]）

### 清忠牌序

- 先把回合内要用的牌打出去，结束阶段换牌时自己余量更可控；自己是全场唯一手牌最少时不会触发换牌。（来源：[1]）

### 卫境

- 每轮限一次，需要使用【杀】或【闪】时可视为使用一张；转化优先级：一轮一次，防守被逼到绝境时当闪用，进攻回合缺杀时当杀用，二者择一不重复。（来源：[1]）
- 卫境一轮一次，刷新节点为一号位回合开始；没当闪用掉可在自己回合出一次杀，不要把转化机会浪费在冗余牌上。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（鲁芝）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 清忠**（鲁芝）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **时机 · 卫境**（鲁芝）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 卫境**（鲁芝）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 卫境**（鲁芝）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luzhi
```
