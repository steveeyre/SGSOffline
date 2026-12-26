---
schema: 3
id: jianggan
name: 蒋干
status: auto-draft
sourceHash: 6199da88cc68fc4e8fa171d8834fb76b3b7d67a2c3d61772e20b4953394e6fd7
---

# 蒋干（jianggan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：蒋干（jianggan）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`6199da88cc68`
- 同族其他技能组（技能组不同，不合并）：[谋蒋干（jianggan_mou）](../generals/jianggan_mou.md)、[SP蒋干（jianggan_sp）](../generals/jianggan_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 伪诚**：「伪诚」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **给牌目标 · 盗书**：「盗书」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **转化优先级 · 盗书**：「盗书」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 蒋干（jianggan） | 3 / male / wei | `brawl` | 控制 / 影响手牌 | 伪诚、盗书 | auto-draft |

## 技能组与差异

### 伪诚（jianggan_weicheng）

- 蒋干（jianggan） · `jianggan_weicheng`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当你交给其他角色手牌后，或你的手牌被其他角色获得后，若你的手牌数小于体力值，你可以摸一张牌。
  - 引用：实现 5 处（`src/engine/game-actions/respond-batch.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-asks-branches.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zero-assert.ts`×2）；登记：否
- 文本一致性：一致

### 盗书（jianggan_daoshu）

- 蒋干（jianggan） · `jianggan_daoshu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择一种花色，获得其他角色的一张手牌。若此牌与你选择的花色：相同，你对其造成1点伤害且此技能视为未发动过；不同，你交给该角色一张其他花色的手牌（若没有需展示所有手牌）。
  - 引用：实现 2 处（`src/engine/game-actions/jianggan-skills.ts`×1、`src/engine/skill-max-uses.ts`×1）；AI 4 处（`src/engine/local-ai-play-tail.ts`×3、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-zero-assert.ts`×4）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（蒋干）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 伪诚**（蒋干）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 盗书**（蒋干）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 盗书**（蒋干）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 盗书**（蒋干）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 盗书**（蒋干）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 蒋干（jianggan）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：伪诚（`jianggan_weicheng`）、盗书（`jianggan_daoshu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=jianggan
```
