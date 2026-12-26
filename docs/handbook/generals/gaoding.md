---
schema: 3
id: gaoding
name: 高定
status: auto-draft
sourceHash: 6317f41aebc54dadf90b62734feaf71fe2ee0ee9e162c4d21e1d13e8f7b5b186
---

# 高定（gaoding）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：高定（gaoding）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`6317f41aebc5`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 叛探**：「叛探」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 叛探**：「叛探」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **发动时机 · 蛮异**：「蛮异」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 蛮异**：「蛮异」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 高定（gaoding） | 4 / male / qun | `brawl` | 控制 / 影响手牌 | 叛探、蛮异 | auto-draft |

## 技能组与差异

### 叛探（gaoding_pantan）

- 高定（gaoding） · `gaoding_pantan`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以将一张牌当【知己知彼】使用，若因此转化与观看的牌包含：伤害牌，你摸一张牌；相同牌名，你视为使用【决斗】，若均满足，你变更势力。
  - 引用：实现 1 处（`src/engine/game-actions/generals-shared.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-ai-legality.ts`×2、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-generals-shared.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 蛮异（gaoding_manyi）

- 高定（gaoding） · `gaoding_manyi`（主动技（active）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以选择一项：1.对一名与你本回合开始时势力相同但此时不同的角色造成1点伤害；2.令一名与你此时势力相同的角色摸两张牌，背水：你不能变更至本回合开始时的势力。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/generals-shared.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-generals-shared.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（高定）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 叛探**（高定）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 叛探**（高定）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 叛探**（高定）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 蛮异**（高定）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 高定（gaoding）

- 定位：控制 / 影响手牌
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 副标签：直伤/技能直伤
- 技能：叛探（`gaoding_pantan`）、蛮异（`gaoding_manyi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=gaoding
```
