---
schema: 3
id: pengyang
name: 彭羕
status: auto-draft
sourceHash: 4a0cf43b11cd74f38ae01bf118f048e628ddb02cc7b540385d1ec9c813dbd7e4
---

# 彭羕（pengyang）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：彭羕（pengyang）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：23（无检查引用：嚣翻；长文本技能：嚣翻；无检查引用：侻失；长文本技能：侻失；无检查引用：寸目）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`4a0cf43b11cd`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 嚣翻**：「嚣翻」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 侻失**：「侻失」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 彭羕（pengyang） | 3 / male / shu | `brawl` | 牌差 / 多摸牌 | 嚣翻、侻失、寸目 | auto-draft |

## 技能组与差异

### 嚣翻（pengyang_xiaofan）

- 彭羕（pengyang） · `pengyang_xiaofan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你需要使用牌时，你可以观看牌堆底的X+1张牌（X为你本回合使用过牌的类别数），并可以使用之，然后此牌结算结束后，你依次执行前X项：1.弃置判定区里的所有牌；2.弃置装备区里的所有牌；3.弃置所有手牌。
  - 引用：实现 8 处（`src/engine/ai-respond/peach-save.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/dodge-or-aoe.ts`×1 等 7 个文件）；AI 7 处（`src/engine/local-ai-play-tail.ts`×3、`src/engine/ai-respond-branches.ts`×2、`src/engine/ai-respond-targets.ts`×1 等 4 个文件）；检查 0 处（无）；登记：是
- 文本一致性：一致

### 侻失（pengyang_tuishi）

- 彭羕（pengyang） · `pengyang_tuishi`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，①你不能使用【无懈可击】；②当你使用牌时，若此牌的点数为字母，你令此牌无效并摸一张牌，然后你对手牌数小于你的角色使用的下一张牌无距离和次数限制；③当你于一回合内第三次使用伤害牌未造成伤害后，本回合“嚣翻”失效。
  - 引用：实现 10 处（`src/engine/card-utils.ts`×3、`src/engine/game-actions/respond-batch.ts`×3、`src/engine/game-actions/card-play-tail.ts`×2 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 寸目（pengyang_cunmu）

- 彭羕（pengyang） · `pengyang_cunmu`（锁定技（locked）；摸牌阶段（on_draw_cards））
  - 权威描述：锁定技，当你摸牌时，改为从牌堆底摸牌。
  - 引用：实现 1 处（`src/engine/game-actions/xuyou-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（彭羕）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 嚣翻**（彭羕）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 嚣翻**（彭羕）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 嚣翻**（彭羕）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **机制 · 侻失**（彭羕）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 侻失**（彭羕）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 侻失**（彭羕）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **边界 · 侻失**（彭羕）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **机制 · 寸目**（彭羕）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 彭羕（pengyang）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：无
- 副标签：额外摸牌
- 技能：嚣翻（`pengyang_xiaofan`）、侻失（`pengyang_tuishi`）、寸目（`pengyang_cunmu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=pengyang
```
