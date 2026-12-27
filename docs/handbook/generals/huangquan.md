---
schema: 3
id: huangquan
name: 黄权
status: auto-draft
sourceHash: 73db15d75dfd3038d01abb329dfe24a98b659b1e1fb08c3e38e80210d3e0cf1b
---

# 黄权（huangquan）

## 形态详情

- 技能组：黄权（huangquan）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：11（无检查引用：点虎）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`73db15d75dfd`
- 同族其他技能组（技能组不同，不合并）：[谋黄权（huangquan_mou）](../generals/huangquan_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 黄权（huangquan） | 3 / male / shu | `balance`、`balance_ext`、`brawl` | 辅助 / 条件补牌 | 点虎、谏计 | auto-draft |

### 黄权（huangquan）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / shu
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：无
- 技能：点虎（`huangquan_dianhu`）、谏计（`huangquan_jianji`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/huangquan.json`。

## 技能组与差异

### 点虎（huangquan_dianhu）

- 黄权（huangquan） · `huangquan_dianhu`（锁定技（locked）；on_damage_dealt）
  - 权威描述：锁定技，游戏开始前，你令一名敌方角色获得“筹进”标记。每回合限两次，己方角色对拥有“筹进”标记的角色造成伤害后摸一张牌。
  - 引用：实现 3 处（`src/engine/game-actions/huangquan-skills.ts`×1、`src/engine/game-state.ts`×1、`src/engine/turn-start-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 谏计（huangquan_jianji）

- 黄权（huangquan） · `huangquan_jianji`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令一名其他角色摸一张牌，然后其可以使用该牌。
  - 引用：实现 9 处（`src/engine/game-actions/skill-use.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm-cases.ts`×1 等 5 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-spec-optional-22.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【举个栗子攻略】道绝の归魏人·黄权参上（站点：小米游戏中心）](https://game.xiaomi.com/viewpoint/1624366642_1749191157931_13)
- [2] [4399三国杀OL 虎贲系列武将：黄权攻略（站点：4399游戏吧）](https://my.4399.com/yxsgqxz/gonglue/33237/)
- [3] [三国杀：黄权 点虎、谏计技能描述（站点：萌娘百科）](https://mzh.moegirl.tw/%E4%B8%89%E5%9B%BD%E6%9D%80:%E9%BB%84%E6%9D%83)

### 点虎

- 按仓库当前文本，游戏开始前令一名敌方角色获得筹进标记；每回合限两次，己方角色对该标记角色造成伤害后，你摸一张牌。（来源：[1]）
- **补牌分配**：标记选敌方核心、处于己方夹击位、容易被队友集火的目标；标记持续到其阵亡，队友集火标记目标可稳定触发摸牌，每回合最多两次，摸到的牌优先留防御。（来源：[1]）
- 点虎目标暴露在明面上容易被先手切入集火，选位上优先考虑处于己方夹击、行动较迟、手牌未调整过的角色；避免把标记挂到防御强、难命中的目标上。（来源：[2]）

### 谏计

- 出牌阶段限一次，令一名其他角色摸一张牌，然后其可以使用该牌；发动可先出牌再发动，被乐不思蜀跳过出牌阶段时无法使用。（来源：[1]）
- **发动时机**：目标选缺牌的核心队友，或需要即时用牌的人；出牌阶段排在用牌节奏中，避免回合快结束才开导致目标来不及用牌。（来源：[1]）
- **补牌分配**：摸到的牌由目标使用，可能触发其自身技能；你不强制把牌留给目标，发动后自己仍要留足回合外防御。（来源：[1]）
- 谏计令目标摸牌无法拒绝，可配合队友破防；目标摸牌后能否用出去取决于其手牌与场面，出牌阶段尽早发动。（来源：[2]）
- 谏计摸的牌可由目标使用，同名牌的使用口径按实体牌处理；把谏计留给能即时用上这张牌的队友，牌差收益最大。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（黄权）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **机制 · 点虎**（黄权）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 点虎**（黄权）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 谏计**（黄权）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 谏计**（黄权）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huangquan
```
