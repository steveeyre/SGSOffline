---
schema: 3
id: zhenji
name: 甄姬 / 界甄姬
status: auto-draft
sourceHash: 83032c83fb7585307fc1c49a3018ecc4c3dc152ffe2e8dabc86adb454f22afa8
---

# 甄姬 / 界甄姬（zhenji）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：甄姬（zhenji）、界甄姬（zhenji_jie）
- 定位：牌差 / 多摸牌
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`83032c83fb75`
- 同族其他技能组（技能组不同，不合并）：[闪甄姬（zhenji_shan）](../generals/zhenji_shan.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「洛神」上的文本/数值不同（涉及 界甄姬、甄姬）：哪些操作可共用、哪些必须按形态分开？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 甄姬（zhenji） | 3 / female / wei | `classic2013`、`balance`、`balance_ext` | 牌差 / 多摸牌 | 洛神、倾国 | auto-draft |
| 界甄姬（zhenji_jie） | 3 / female / wei | `brawl` | 牌差 / 多摸牌 | 洛神、倾国 | auto-draft |

## 技能组与差异

### 洛神（zhenji_luoshen）

- 界甄姬（zhenji_jie） · `zhenji_jie_luoshen`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以进行判定，并获得生效后的判定牌，然后若你本次获得的牌颜色均相同，你可以重复此流程；你的手牌上限 +X（X 为你本回合因“洛神”获得的牌数）。
  - 引用：实现 9 处（`src/engine/turn-start-phase.ts`×4、`src/engine/general-meta.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_variant-text-data.ts`×2、`checks/modes/_checks-oddity.ts`×2、`checks/engine/_checks-ai.ts`×1 等 5 个文件）；登记：否
- 甄姬（zhenji） · `zhenji_luoshen`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以进行判定，若结果为黑色，你获得此牌并可重复此流程。
  - 引用：实现 8 处（`src/engine/turn-start-phase.ts`×4、`src/engine/general-meta.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/modes/_checks-oddity.ts`×2、`checks/engine/_checks-ai.ts`×1、`checks/engine/_checks-skills-3.ts`×1 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 倾国（zhenji_qingguo）

- 甄姬（zhenji）、界甄姬（zhenji_jie） · `zhenji_qingguo`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可以将一张黑色手牌当【闪】使用或打出。
  - 引用：实现 4 处（`src/engine/hand-tendency.ts`×2、`src/engine/game-actions/dodge-response.ts`×1、`src/engine/general-meta.ts`×1）；AI 8 处（`src/engine/ai-synergy.ts`×4、`src/engine/ai-forecast.ts`×2、`src/engine/ai-respond-helpers.ts`×1 等 4 个文件）；检查 1 处（`checks/engine/_checks-ai.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（甄姬、界甄姬）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 洛神**（甄姬、界甄姬）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 洛神**（甄姬、界甄姬）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 洛神**（甄姬）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 倾国**（甄姬、界甄姬）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 倾国**（甄姬、界甄姬）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **复用 · 倾国**（甄姬）：与 界甄姬 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **留牌 · 洛神**（界甄姬）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **复用 · 倾国**（界甄姬）：与 甄姬 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 甄姬（zhenji）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / wei
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：洛神（`zhenji_luoshen`）、倾国（`zhenji_qingguo`）

### 界甄姬（zhenji_jie）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：界（基武将：甄姬（zhenji））
- 副标签：防御/肉盾
- 技能：洛神（`zhenji_jie_luoshen`）、倾国（`zhenji_qingguo`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhenji
```
