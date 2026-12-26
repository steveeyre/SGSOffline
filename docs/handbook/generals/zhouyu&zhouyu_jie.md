---
schema: 3
id: zhouyu
name: 周瑜 / 界周瑜
status: auto-draft
sourceHash: 924d5ad745ed8b74bf6fec0f43d51bd22e3512167c15434fde65438e91822236
---

# 周瑜 / 界周瑜（zhouyu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：周瑜（zhouyu）、界周瑜（zhouyu_jie）
- 定位：牌差 / 多摸牌
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`924d5ad745ed`
- 同族其他技能组（技能组不同，不合并）：[谋周瑜（zhouyu_mou）](../generals/zhouyu_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「英姿、反间」上的文本/数值不同（涉及 界周瑜、周瑜）：哪些操作可共用、哪些必须按形态分开？
- [ ] **补牌分配 · 英姿**：「英姿」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **给牌目标 · 反间**：「反间」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **卖血安全线 · 反间**：「反间」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 周瑜（zhouyu） | 3 / male / wu | `classic2013` | 牌差 / 多摸牌 | 英姿、反间 | auto-draft |
| 界周瑜（zhouyu_jie） | 3 / male / wu | `balance`、`balance_ext`、`brawl` | 牌差 / 多摸牌 | 英姿、反间 | auto-draft |

## 技能组与差异

### 英姿（zhouyu_yingzi）

- 界周瑜（zhouyu_jie） · `zhouyu_jie_yingzi`（锁定技（locked）；摸牌阶段（on_draw_cards））
  - 权威描述：锁定技，摸牌阶段你多摸一张牌；弃牌阶段，你改为调整手牌至三张。
  - 引用：实现 21 处（`src/engine/general-meta.ts`×5、`src/engine/game-actions/respond-confirm.ts`×4、`src/engine/game-actions/respond-batch.ts`×2 等 9 个文件）；AI 4 处（`src/engine/ai-guanxing.ts`×2、`src/engine/local-ai.ts`×2）；检查 13 处（`checks/engine/_checks-skills-1.ts`×4、`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_variant-text-data.ts`×2 等 6 个文件）；登记：否
- 周瑜（zhouyu） · `zhouyu_yingzi`（锁定技（locked）；摸牌阶段（on_draw_cards））
  - 权威描述：锁定技，摸牌阶段你多摸一张牌。
  - 引用：实现 13 处（`src/engine/general-meta.ts`×5、`src/engine/game-actions/respond-confirm.ts`×2、`src/engine/game-actions/respond-batch.ts`×1 等 8 个文件）；AI 2 处（`src/engine/ai-guanxing.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_variant-text-data.ts`×1、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 反间（zhouyu_fanjian）

- 周瑜（zhouyu） · `zhouyu_fanjian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，令一名其他角色选择一种花色，然后该角色获得你的一张手牌并展示之，若花色不同则你对其造成1点伤害。
  - 引用：实现 3 处（`src/engine/game-actions/card-play-tail.ts`×1、`src/engine/game-actions/skill-use.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 7 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×2、`src/engine/ai-skill-option.ts`×1）；检查 3 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界周瑜（zhouyu_jie） · `zhouyu_jie_fanjian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以展示一张手牌，将其交给一名其他角色并令其本回合非锁定技失效，然后其选择一项：1.展示所有手牌并弃置与其花色相同的所有牌（至少两张）；2.失去1点体力。
  - 引用：实现 7 处（`src/engine/game-actions/card-play-tail.ts`×5、`src/engine/game-actions/skill-use.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 12 处（`src/engine/local-ai-play.ts`×8、`src/engine/local-ai.ts`×3、`src/engine/ai-skill-option.ts`×1）；检查 9 处（`checks/engine/_checks-phase-limit-95.ts`×4、`checks/engine/_legal-check.ts`×2、`checks/engine/_variant-text-data.ts`×2 等 4 个文件）；登记：是
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（周瑜、界周瑜）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 英姿**（周瑜、界周瑜）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 反间**（周瑜、界周瑜）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 反间**（周瑜、界周瑜）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 反间**（周瑜、界周瑜）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **代价 · 反间**（界周瑜）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 反间**（界周瑜）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 周瑜（zhouyu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / wu
- 将池：`classic2013`
- 变体关系：无
- 技能：英姿（`zhouyu_yingzi`）、反间（`zhouyu_fanjian`）

### 界周瑜（zhouyu_jie）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / wu
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：界（基武将：周瑜（zhouyu））
- 技能：英姿（`zhouyu_jie_yingzi`）、反间（`zhouyu_jie_fanjian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhouyu
```
