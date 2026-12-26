---
schema: 3
id: xuelingyun
name: 薛灵芸
status: auto-draft
sourceHash: 780ad9200ee0adf440141ad581bba2eefa16e5852922af01ce8415baceff4cc3
---

# 薛灵芸（xuelingyun）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：薛灵芸（xuelingyun）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`780ad9200ee0`
- 同族其他技能组（技能组不同，不合并）：[SP薛灵芸（xuelingyun_sp）](../generals/xuelingyun_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 霞泪**：「霞泪」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **卖血安全线 · 暗织**：「暗织」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 薛灵芸（xuelingyun） | 3 / female / wei | `brawl` | 牌差 / 多摸牌 | 霞泪、暗织 | auto-draft |

## 技能组与差异

### 霞泪（xuelingyun_xialei）

- 薛灵芸（xuelingyun） · `xuelingyun_xialei`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当你的红色牌进入弃牌堆后，你可以观看牌堆顶的X张牌（X为3减此前本回合发动过此技能的次数），获得其中一张并可以将其余牌置于牌堆底。
  - 引用：实现 2 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×2）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

### 暗织（xuelingyun_anzhi）

- 薛灵芸（xuelingyun） · `xuelingyun_anzhi`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：出牌阶段，或当你受到伤害后，你可以进行一次判定，若结果为：红色，你重置“霞泪”的发动次数；黑色，你可以令一名角色（当前回合角色除外）获得本回合进入弃牌堆的两张牌且本回合此技能失效。
  - 引用：实现 2 处（`src/engine/game-actions/brawl-active-new-skills.ts`×1、`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（薛灵芸）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 霞泪**（薛灵芸）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 霞泪**（薛灵芸）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 暗织**（薛灵芸）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **结算 · 暗织**（薛灵芸）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 暗织**（薛灵芸）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 薛灵芸（xuelingyun）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：无
- 技能：霞泪（`xuelingyun_xialei`）、暗织（`xuelingyun_anzhi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuelingyun
```
