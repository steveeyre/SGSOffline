---
schema: 3
id: zhugejin
name: 诸葛瑾 / 界诸葛瑾
status: auto-draft
sourceHash: 7ad1ef8533653702d2e4ea6d0221551821051ccebd733ca8b03e90446b2dc176
---

# 诸葛瑾 / 界诸葛瑾（zhugejin）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：诸葛瑾（zhugejin）、界诸葛瑾（zhugejin_jie）
- 定位：辅助 / 条件补牌；控制 / 控制判定
- 合并形态数：2
- 审校优先级：13（变体（界））
- 需作者确认：6 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`7ad1ef853365`
- 同族其他技能组（技能组不同，不合并）：[谋诸葛瑾（zhugejin_mou）](../generals/zhugejin_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「缓释、弘援、明哲」上的文本/数值不同（涉及 诸葛瑾、界诸葛瑾）：哪些操作可共用、哪些必须按形态分开？
- [ ] **判定与控顶 · 缓释**：「缓释」的判定/控顶策略：什么时候改判或控顶，哪些判定值得交牌？
- [ ] **给牌目标 · 弘援**：「弘援」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **使用时机 · 弘援**：「弘援」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **代价取舍 · 明哲**：「明哲」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 明哲**：「明哲」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 诸葛瑾（zhugejin） | 3 / male / wu | `classic2013`、`balance`、`balance_ext` | 辅助 / 条件补牌 | 缓释、弘援、明哲 | auto-draft |
| 界诸葛瑾（zhugejin_jie） | 3 / male / wu | `brawl` | 控制 / 控制判定 | 明哲、缓释、弘援 | auto-draft |

## 技能组与差异

### 缓释（zhugejin_huanshi）

- 诸葛瑾（zhugejin） · `zhugejin_huanshi`（被动技（passive）；判定时（on_judge））
  - 权威描述：当一名角色的判定牌生效前，你可以令其观看你的手牌和装备区，并选择你的一张牌，然后你打出此牌代替判定牌。
  - 引用：实现 7 处（`src/engine/turn-judge-phase.ts`×3、`src/engine/game-actions/respond-simple.ts`×2、`src/engine/game-actions/judge.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-forecast.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界诸葛瑾（zhugejin_jie） · `zhugejin_jie_huanshi`（被动技（passive）；判定时（on_judge））
  - 权威描述：当一名角色的判定牌生效前，你可以令其观看你的手牌和装备区，并选择你的一张牌，然后你用此牌代替判定牌。
  - 引用：实现 7 处（`src/engine/turn-judge-phase.ts`×3、`src/engine/game-actions/respond-simple.ts`×2、`src/engine/game-actions/judge.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-forecast.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_variant-coverage-check.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 弘援（zhugejin_hongyuan）

- 诸葛瑾（zhugejin） · `zhugejin_hongyuan`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段，你可以少摸一张牌，令至多两名其他角色各摸一张牌。
  - 引用：实现 6 处（`src/engine/turn-phase-flow.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-engine-rules.ts`×8、`checks/engine/_checks-spec-optional-46.ts`×2、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界诸葛瑾（zhugejin_jie） · `zhugejin_jie_hongyuan`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：每阶段限一次，当你一次获得至少两张牌后，你可以交给至多两名其他角色各一张牌。
  - 引用：实现 14 处（`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/respond-confirm.ts`×2、`src/engine/game-actions/respond-skill-activate.ts`×2 等 8 个文件）；AI 3 处（`src/engine/local-ai.ts`×2、`src/engine/ai-respond-targets.ts`×1）；检查 16 处（`checks/engine/_checks-engine-rules.ts`×8、`checks/engine/_checks-skills-1.ts`×2、`checks/engine/_checks-skills-4.ts`×2 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 明哲（zhugejin_mingzhe）

- 界诸葛瑾（zhugejin_jie） · `zhugejin_jie_mingzhe`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你于出牌阶段外失去红色牌后，你展示之并摸一张牌。
  - 引用：实现 5 处（`src/engine/game-actions/zhugejin-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1）；AI 4 处（`src/engine/ai-respond-branches.ts`×2、`src/engine/local-ai.ts`×2）；检查 7 处（`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_variant-text-data.ts`×2 等 4 个文件）；登记：否
- 诸葛瑾（zhugejin） · `zhugejin_mingzhe`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你于回合外因使用、打出或弃置而失去一张红色牌时，你可以摸一张牌。
  - 引用：实现 4 处（`src/engine/game-actions/zhugejin-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1）；AI 2 处（`src/engine/ai-respond-branches.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_checks-core.ts`×1、`checks/engine/_checks-engine-rules.ts`×1 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（诸葛瑾）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 缓释**（诸葛瑾、界诸葛瑾）：判定前检查改判牌/花色；只为关键判定（乐/兵粮/闪电/八卦等）交牌。
- **结算 · 缓释**（诸葛瑾、界诸葛瑾）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **时机 · 弘援**（诸葛瑾、界诸葛瑾）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **时机 · 明哲**（诸葛瑾）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 明哲**（诸葛瑾）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 明哲**（诸葛瑾、界诸葛瑾）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **定位**（界诸葛瑾）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **机制 · 明哲**（界诸葛瑾）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 弘援**（界诸葛瑾）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 诸葛瑾（zhugejin）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / wu
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：缓释（`zhugejin_huanshi`）、弘援（`zhugejin_hongyuan`）、明哲（`zhugejin_mingzhe`）

### 界诸葛瑾（zhugejin_jie）

- 定位：控制 / 控制判定
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：界（基武将：诸葛瑾（zhugejin））
- 技能：明哲（`zhugejin_jie_mingzhe`）、缓释（`zhugejin_jie_huanshi`）、弘援（`zhugejin_jie_hongyuan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugejin
```
