---
schema: 3
id: xuezong
name: 薛综
status: auto-draft
sourceHash: 01c7a5a91aa46afc38542f92cff0c9516b92c34b033a837063ec303f4199783a
---

# 薛综（xuezong）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：薛综（xuezong）
- 定位：牌差 / 破坏手牌
- 合并形态数：1
- 审校优先级：9（无检查引用：复难；长文本技能：诫训）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`01c7a5a91aa4`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 诫训**：「诫训」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 诫训**：「诫训」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 薛综（xuezong） | 3 / male / wu | `brawl` | 牌差 / 破坏手牌 | 复难、诫训 | auto-draft |

## 技能组与差异

### 复难（xuezong_funan）

- 薛综（xuezong） · `xuezong_funan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当其他角色使用或打出牌响应你使用的牌时，你可以令其获得你使用的牌（其本回合不能使用或打出此牌），然后你获得其使用或打出的牌。
  - 引用：实现 5 处（`src/engine/game-actions/respond-tail.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/card-use.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 诫训（xuezong_jiexun）

- 薛综（xuezong） · `xuezong_jiexun`（主动技（active）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以令一名其他角色摸等同于场上♦牌数的牌，然后其弃置X张牌（X为此前此技能发动过的次数）。若该角色因此弃置了所有牌，你失去此技能，并将复难改为“当其他角色使用或打出牌响应你使用的牌时，你获得其使用或打出的牌，并可令其获得你使用的牌（其本回合不能使用或打出此牌）。”
  - 引用：实现 6 处（`src/engine/turn-end-phase.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm-cases.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-39.ts`×2、`checks/engine/_checks-skills-1b.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（薛综）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 复难**（薛综）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 诫训**（薛综）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 诫训**（薛综）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 薛综（xuezong）

- 定位：牌差 / 破坏手牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：复难（`xuezong_funan`）、诫训（`xuezong_jiexun`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuezong
```
