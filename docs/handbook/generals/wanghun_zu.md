---
schema: 3
id: wanghun_zu
name: 族王浑
status: auto-draft
sourceHash: 95555f14042e91f5e98f2b3aaf6e207dfe571039f4f2bd604a3cee9b8fb864aa
---

# 族王浑（wanghun_zu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：族王浑（wanghun_zu）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：26（变体（族）；零实现引用：中流；无检查引用：中流）
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`95555f14042e`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **运行逻辑 · 中流**：静态扫描未找到「中流」的实现引用，无法确认其实际运行逻辑：请确认触发/结算要点，或说明它属于通用机制。
- [ ] **给牌目标 · 抚循**：「抚循」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **发动时机 · 抚循**：「抚循」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **发动时机 · 沉雅**：「沉雅」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **转化优先级 · 中流**：「中流」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族王浑（wanghun_zu） | 3 / male / wei | `brawl` | 辅助 / 条件补牌 | 抚循、沉雅、中流 | auto-draft |

## 技能组与差异

### 抚循（wanghun_zu_fuxun）

- 族王浑（wanghun_zu） · `wanghun_zu_fuxun`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择一项：1.获得一名其他角色的一张手牌；2.交给一名其他角色一张手牌。若其手牌数与你相同且于本阶段仅以此法变化过，你可以将一张牌当任意一张基本牌使用。
  - 引用：实现 7 处（`src/engine/game-actions/wanghun-zu-skills.ts`×5、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/responses/support.ts`×1）；AI 5 处（`src/engine/ai-play-skill-offers.ts`×4、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-skills-3.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-4b.ts`×2 等 5 个文件）；登记：是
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

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 族王浑（wanghun_zu）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 副标签：给牌
- 技能：抚循（`wanghun_zu_fuxun`）、沉雅（`wanghun_zu_chenya`）、中流（`wangling_zu_zhongliu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wanghun_zu
```
