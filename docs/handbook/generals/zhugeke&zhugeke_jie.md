---
schema: 3
id: zhugeke
name: 诸葛恪 / 界诸葛恪
status: auto-draft
sourceHash: 65909cc2af912f94685a522ee841c2e8772dabcc68c0ad7bd881b5ab51591ac2
---

# 诸葛恪 / 界诸葛恪（zhugeke）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：诸葛恪（zhugeke）、界诸葛恪（zhugeke_jie）
- 定位：防御 / 肉盾；直伤 / 技能直伤
- 合并形态数：2
- 审校优先级：7（变体（界））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`65909cc2af91`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「傲才」上的文本/数值不同（涉及 诸葛恪、界诸葛恪）：哪些操作可共用、哪些必须按形态分开？
- [ ] **补牌分配 · 傲才**：「傲才」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **卖血安全线 · 黩武**：「黩武」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 黩武**：「黩武」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 诸葛恪（zhugeke） | 3 / male / wu | `balance_ext` | 防御 / 肉盾 | 傲才、黩武 | auto-draft |
| 界诸葛恪（zhugeke_jie） | 3 / male / wu | `brawl` | 直伤 / 技能直伤 | 傲才、黩武 | auto-draft |

## 技能组与差异

### 傲才（zhugeke_aocai）

- 诸葛恪（zhugeke） · `zhugeke_aocai`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你的回合外，每当你需要使用或打出一张基本牌时，你可以观看牌堆顶的两张牌，然后使用或打出其中一张。
  - 引用：实现 6 处（`src/engine/game-actions/dodge-response.ts`×3、`src/engine/ai-respond/dodge-or-aoe.ts`×1、`src/engine/game-actions/respond-batch.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_pending-coverage-check.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界诸葛恪（zhugeke_jie） · `zhugeke_jie_aocai`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你的回合外，每当你需要使用或打出一张基本牌时，你可以观看牌堆顶的两张牌（若你没有手牌，则改为四张牌），然后使用或打出其中一张。
  - 引用：实现 7 处（`src/engine/game-actions/dodge-response.ts`×4、`src/engine/ai-respond/dodge-or-aoe.ts`×1、`src/engine/game-actions/respond-batch.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_pending-coverage-check.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

### 黩武（zhugeke_duwu）

- 诸葛恪（zhugeke）、界诸葛恪（zhugeke_jie） · `zhugeke_duwu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以弃置X张牌，对你攻击范围内的一名其他角色造成1点伤害（X为其体力值）；若其因此进入濒死，结算后你失去1点体力且本阶段此技能失效。
  - 引用：实现 8 处（`src/engine/general-meta.ts`×4、`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/hand-tendency.ts`×1 等 4 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×2）；检查 21 处（`checks/engine/_checks-ai-b.ts`×10、`checks/engine/_legal-check.ts`×5、`checks/modes/_checks-oddity.ts`×4 等 4 个文件）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（诸葛恪）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 傲才**（诸葛恪、界诸葛恪）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 黩武**（诸葛恪、界诸葛恪）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 黩武**（诸葛恪、界诸葛恪）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 黩武**（诸葛恪、界诸葛恪）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **目标 · 黩武**（诸葛恪、界诸葛恪）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **复用 · 黩武**（诸葛恪）：与 界诸葛恪 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **定位**（界诸葛恪）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **复用 · 黩武**（界诸葛恪）：与 诸葛恪 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 诸葛恪（zhugeke）

- 定位：防御 / 肉盾
- 体力/性别/势力：3 / male / wu
- 将池：`balance_ext`
- 变体关系：无
- 技能：傲才（`zhugeke_aocai`）、黩武（`zhugeke_duwu`）

### 界诸葛恪（zhugeke_jie）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：界（基武将：诸葛恪（zhugeke））
- 技能：傲才（`zhugeke_jie_aocai`）、黩武（`zhugeke_duwu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugeke
```
