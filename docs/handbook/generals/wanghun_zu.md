---
schema: 3
id: wanghun_zu
name: 族王浑
status: auto-draft
sourceHash: 52dfa2a8d496bd8b79858f65794a5eddd073f345e4b21f672ec5a497250a2a1d
---

# 族王浑（wanghun_zu）

## 形态详情

- 技能组：族王浑（wanghun_zu）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：26（变体（族）；零实现引用：中流；无检查引用：中流）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`52dfa2a8d496`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族王浑（wanghun_zu） | 3 / male / wei | `brawl` | 辅助 / 条件补牌 | 抚循、沉雅、中流 | auto-draft |

### 族王浑（wanghun_zu）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 副标签：给牌
- 技能：抚循（`wanghun_zu_fuxun`）、沉雅（`wanghun_zu_chenya`）、中流（`wangling_zu_zhongliu`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/wanghun_zu.json`。

## 技能组与差异

### 抚循（wanghun_zu_fuxun）

- 族王浑（wanghun_zu） · `wanghun_zu_fuxun`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择一项：1.获得一名其他角色的一张手牌；2.交给一名其他角色一张手牌。若其手牌数与你相同且于本阶段仅以此法变化过，你可以将一张牌当任意一张基本牌使用。
  - 引用：实现 8 处（`src/engine/game-actions/wanghun-zu-skills.ts`×4、`src/engine/game-actions/responses/support.ts`×3、`src/engine/activation-preselect.ts`×1）；AI 6 处（`src/engine/ai-play-skill-offers.ts`×4、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 12 处（`checks/engine/_checks-skills-3.ts`×3、`checks/engine/_checks-wang-zu.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2 等 6 个文件）；登记：是
- 文本一致性：一致

### 沉雅（wanghun_zu_chenya）

- 族王浑（wanghun_zu） · `wanghun_zu_chenya`（被动技（passive）；出牌阶段（主动）（active））
  - 权威描述：当一名角色发动“出牌阶段限一次”的技能后，你可以令其重铸若干张牌名字数为 X 的牌（X 为其手牌数）。
  - 引用：实现 9 处（`src/engine/game-actions/responses/support.ts`×3、`src/engine/game-actions/responses/control.ts`×2、`src/engine/game-actions/skill-use.ts`×2 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-3.ts`×1）；登记：否
- 文本一致性：一致

### 中流（wangling_zu_zhongliu）

- 族王浑（wanghun_zu） · `wangling_zu_zhongliu`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你使用牌时，若此牌不为同族角色的手牌，你武将牌上的技能视为未发动过。
  - 引用：实现 0 处（无）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【门阀士族】太原王氏族王浑武将攻略（站点：4399手游论坛）](https://bbs.4399.cn/thread-view-tid-48133511)
- [2] [族王浑讲解：抚循印基本牌与排序要点（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?filter=heat&mobile=no&mod=viewthread&orderby=heats&tid=1741682)
- [3] [三国杀族王浑武将技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/574)

### 抚循

- **给牌目标**：出牌阶段限一次，二选一：获得一名其他角色一张手牌，或交给一名其他角色一张手牌；队友可给牌、敌人可讨牌；若其手牌数与你相同且本阶段仅以此法变化过，可将一张牌当任意基本牌使用。（来源：[1]）
- **发动时机**：印基本牌的条件是双方牌数相同且本阶段只被此法变化过；你牌多就给目标一牌、牌少就拿目标一牌，双方差两牌即可触发；先挂装备调整手牌数再发动抚循，本阶段不要再用牌改变其手牌。（来源：[1]）
- 抚循可调控场上手牌数，与出牌阶段限一次的武将有配合；沉雅在对方限次技能发动后的空闲时点插入重铸，字数X取发动者当前手牌数。（来源：[3]）

### 沉雅

- **发动时机**：当一名角色发动“出牌阶段限一次”的技能后，可令其重铸若干张牌名字数为X的牌（X为其手牌数）；沉雅触发面广，但多数情况下凑不出可重铸的字数，多为添头配合。（来源：[1]）

### 中流

- **转化优先级**：用身上装备当杀触发抚循可同时触发中流刷新抚循；武器牌当杀的范围按武器牌自身范围算，-1马同理；多张装备不要一次性挂完，留装备配合多次抚循印卡。（来源：[1]）

### 严格排序

- 优先挂装备调整自己的手牌数，再发动抚循讨牌或给队友牌；本回合该角色手牌数已发生过变化（用过牌或获得牌）就无法再触发印卡。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族王浑）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 抚循**（族王浑）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 抚循**（族王浑）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 沉雅**（族王浑）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 沉雅**（族王浑）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 中流**（族王浑）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 中流**（族王浑）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **复用 · 中流**（族王浑）：与 族王广、族王凌、族王沦 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wanghun_zu
```
