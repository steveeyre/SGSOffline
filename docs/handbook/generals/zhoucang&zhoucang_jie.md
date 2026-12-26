---
schema: 3
id: zhoucang
name: 周仓 / 界周仓
status: auto-draft
sourceHash: bf7ad678565d8dd6c54d425d5913741f2f992abe07fb85c0d168e17e312aff80
---

# 周仓 / 界周仓（zhoucang）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：周仓（zhoucang）、界周仓（zhoucang_jie）
- 定位：菜刀 / 多刀；菜刀 / 强中
- 合并形态数：2
- 审校优先级：5（变体（界））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`bf7ad678565d`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「忠勇」上的文本/数值不同（涉及 界周仓、周仓）：哪些操作可共用、哪些必须按形态分开？
- [ ] **给牌目标 · 忠勇**：「忠勇」的给牌/分配目标：给谁、给什么、自己至少留几张？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 周仓（zhoucang） | 4 / male / shu | `balance`、`balance_ext` | 菜刀 / 多刀 | 忠勇 | auto-draft |
| 界周仓（zhoucang_jie） | 4 / male / shu | `brawl` | 菜刀 / 强中 | 忠勇 | auto-draft |

## 技能组与差异

### 忠勇（zhoucang_zhongyong）

- 界周仓（zhoucang_jie） · `zhoucang_jie_zhongyong`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】后，你可以将此【杀】以及目标角色使用的【闪】交给一名其他角色，若其获得的牌中有红色，则其可以对你攻击范围内的角色使用一张【杀】。若其获得的牌中有黑色，其摸一张牌。
  - 引用：实现 6 处（`src/engine/game-actions/card-play-tail.ts`×4、`src/engine/hand-tendency.ts`×2）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 5 处（`checks/engine/_checks-skills-2.ts`×3、`checks/engine/_variant-text-data.ts`×2）；登记：否
- 周仓（zhoucang） · `zhoucang_zhongyong`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你对其他角色使用【杀】结算结束后，你可以将此【杀】或目标角色使用的【闪】交给另一名其他角色，然后若你交给其的牌为红色，其可以对你攻击范围内的一名角色使用一张【杀】。
  - 引用：实现 3 处（`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-2.ts`×2、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（周仓、界周仓）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 忠勇**（周仓、界周仓）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **目标 · 忠勇**（周仓、界周仓）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 忠勇**（周仓、界周仓）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 周仓（zhoucang）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：忠勇（`zhoucang_zhongyong`）

### 界周仓（zhoucang_jie）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：界（基武将：周仓（zhoucang））
- 技能：忠勇（`zhoucang_jie_zhongyong`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhoucang
```
