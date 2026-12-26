---
schema: 3
id: sunchen
name: 孙綝
status: auto-draft
sourceHash: 001d99488fe818d34eb5192ba43237b2db20e4c860d39662fe6caef569b4677a
---

# 孙綝（sunchen）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：孙綝（sunchen）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：6
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`001d99488fe8`
- 同族其他技能组（技能组不同，不合并）：[势孙綝（sunchen_shi）](../generals/sunchen_shi.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 自固**：「自固」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 自固**：「自固」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 作威**：「作威」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孙綝（sunchen） | 4 / male / wu | `brawl` | 直伤 / 技能直伤 | 自固、作威 | auto-draft |

## 技能组与差异

### 自固（sunchen_zigu）

- 孙綝（sunchen） · `sunchen_zigu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置一张牌，选择自己或一名装备区里有牌的其他角色，你获得其装备区里的一张牌。若你手牌中没有此次以此法获得的其他角色的装备牌，你摸一张牌。
  - 引用：实现 4 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/hand-tendency.ts`×1、`src/engine/skill-state.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-skills-1b.ts`×5、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_legal-check.ts`×1）；登记：是
- 文本一致性：一致

### 作威（sunchen_zuowei）

- 孙綝（sunchen） · `sunchen_zuowei`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你于回合内使用牌时，若你的手牌数：大于X，你可以令此牌不能被响应；等于X，你可以对一名其他角色造成1点伤害；小于X，你可以摸两张牌且本回合不能再发动此项效果（X为你装备区里的牌数，至少为1）。
  - 引用：实现 5 处（`src/engine/game-actions/card-use.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/direct-damage.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-1b.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孙綝）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 自固**（孙綝）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 自固**（孙綝）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 自固**（孙綝）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 作威**（孙綝）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 孙綝（sunchen）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：自固（`sunchen_zigu`）、作威（`sunchen_zuowei`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunchen
```
