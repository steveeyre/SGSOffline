---
schema: 3
id: guanping_sp
name: SP关平
status: auto-draft
sourceHash: 7e28b8d9ff005b113cc7fd4fa55660dc9cb64b2df643ba0f1ca5f2f6e8562c7f
---

# SP关平（guanping_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP关平（guanping_sp）
- 定位：菜刀 / 连杀
- 合并形态数：1
- 审校优先级：10（变体（SP）；无检查引用：义继）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`7e28b8d9ff00`
- 同族其他技能组（技能组不同，不合并）：[界关平（guanping_jie）](../generals/guanping_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 义继**：「义继」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 龙吟**：「龙吟」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 龙吟**：「龙吟」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP关平（guanping_sp） | 4 / male / shu | `brawl` | 菜刀 / 连杀 | 义继、龙吟 | auto-draft |

## 技能组与差异

### 义继（guanping_sp_yiji）

- SP关平（guanping_sp） · `guanping_sp_yiji`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以将一张红色牌当【杀】使用或打出。
  - 引用：实现 3 处（`src/engine/game-actions/card-play.ts`×1、`src/engine/game-actions/card-use.ts`×1、`src/engine/game-actions/guanping-sp-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×3、`src/engine/ai-respond-helpers.ts`×1、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 龙吟（guanping_sp_longyin）

- SP关平（guanping_sp） · `guanping_sp_longyin`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当一名角色使用或打出【杀】时，你可以弃置一张牌令此【杀】不计入次数限制。若此【杀】为红色，你于回合结束时摸一张牌；若你弃置的牌与此【杀】颜色相同，其于回合结束时摸一张牌。
  - 引用：实现 2 处（`src/engine/game-actions/card-play.ts`×1、`src/engine/game-actions/guanping-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-b22.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP关平）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 义继**（SP关平）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **留牌 · 义继**（SP关平）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 龙吟**（SP关平）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 龙吟**（SP关平）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 龙吟**（SP关平）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP关平（guanping_sp）

- 定位：菜刀 / 连杀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：义继（`guanping_sp_yiji`）、龙吟（`guanping_sp_longyin`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guanping_sp
```
