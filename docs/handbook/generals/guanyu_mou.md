---
schema: 3
id: guanyu_mou
name: 谋关羽
status: auto-draft
sourceHash: d57ee5b16b045cd1dd2550e7517a9177acc04d1d303e797f520350884ba419de
---

# 谋关羽（guanyu_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋关羽（guanyu_mou）
- 定位：菜刀 / 加伤
- 合并形态数：1
- 审校优先级：13（变体（谋））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`d57ee5b16b04`
- 同族其他技能组（技能组不同，不合并）：[关羽 / 界关羽（guanyu）](../generals/guanyu&guanyu_jie.md)、[SP关羽（guanyu_sp）](../generals/guanyu_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 威势**：「威势」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 威势**：「威势」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **转化优先级 · 倨傲**：「倨傲」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 倨傲**：「倨傲」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋关羽（guanyu_mou） | 4 / male / shu | `brawl` | 菜刀 / 加伤 | 冠武、威势、倨傲 | auto-draft |

## 技能组与差异

### 冠武（guanyu_mou_guanwu）

- 谋关羽（guanyu_mou） · `guanyu_mou_guanwu`（锁定技（locked）；回合开始时（on_turn_start））
  - 权威描述：锁定技，回合开始时，你从场上，弃牌堆，牌堆中获得【青龙偃月刀】。本轮你每使用两张【杀】后，你本轮通过【杀】造成的伤害+1。
  - 引用：实现 2 处（`src/engine/game-actions/five-new-generals-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-five-new-generals.ts`×1）；登记：否
- 文本一致性：一致

### 威势（guanyu_mou_weishi）

- 谋关羽（guanyu_mou） · `guanyu_mou_weishi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每回合每项限一次，1.你成为其他角色非伤害牌目标后，可弃置半数手牌（向上取整），令此牌对你无效；2.其他角色使用目标包括你的伤害牌结算后，你可摸两张牌，并可对其使用一张【杀】。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-five-new-generals.ts`×2）；登记：否
- 文本一致性：一致

### 倨傲（guanyu_mou_juao）

- 谋关羽（guanyu_mou） · `guanyu_mou_juao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可弃置一张牌然后视为对攻击范围内任意名其他角色使用一张无次数限制的【杀】或普通锦囊牌，若如此做，此牌目标下次使用的【杀】或普通锦囊牌无次数限制且须额外指定你为目标。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-five-new-generals.ts`×3、`checks/engine/_checks-ai-legality.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋关羽）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 冠武**（谋关羽）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 威势**（谋关羽）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 威势**（谋关羽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 威势**（谋关羽）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **边界 · 威势**（谋关羽）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 倨傲**（谋关羽）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 倨傲**（谋关羽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 倨傲**（谋关羽）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 倨傲**（谋关羽）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 倨傲**（谋关羽）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋关羽（guanyu_mou）

- 定位：菜刀 / 加伤
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：谋（基武将：关羽（guanyu））
- 技能：冠武（`guanyu_mou_guanwu`）、威势（`guanyu_mou_weishi`）、倨傲（`guanyu_mou_juao`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guanyu_mou
```
