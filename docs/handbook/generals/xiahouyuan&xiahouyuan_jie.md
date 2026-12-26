---
schema: 3
id: xiahouyuan
name: 夏侯渊 / 界夏侯渊
status: auto-draft
sourceHash: a50fb5fdd48e1d792b4f4510fc214905638fc60e420944e23d26eb3426c584b4
---

# 夏侯渊 / 界夏侯渊（xiahouyuan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：夏侯渊（xiahouyuan）、界夏侯渊（xiahouyuan_jie）
- 定位：菜刀 / 多刀
- 合并形态数：2
- 审校优先级：13（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`a50fb5fdd48e`
- 同族其他技能组（技能组不同，不合并）：[SP夏侯渊（xiahouyuan_sp）](../generals/xiahouyuan_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「神速」上的文本/数值不同（涉及 界夏侯渊、夏侯渊）：哪些操作可共用、哪些必须按形态分开？
- [ ] **转化优先级 · 神速**：「神速」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **代价取舍 · 神速**：「神速」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 夏侯渊（xiahouyuan） | 4 / male / wei | `classic2013`、`balance`、`balance_ext` | 菜刀 / 多刀 | 神速 | auto-draft |
| 界夏侯渊（xiahouyuan_jie） | 4 / male / wei | `brawl` | 菜刀 / 多刀 | 神速、设变、整辎 | auto-draft |

## 技能组与差异

### 神速（xiahouyuan_shensu）

- 界夏侯渊（xiahouyuan_jie） · `xiahouyuan_jie_shensu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：你可以选择至多三项：1.跳过判定阶段和摸牌阶段；2.跳过出牌阶段并弃置一张装备牌；3.翻面。你每选择一项，便视为你使用一张无距离限制的【杀】。
  - 引用：实现 10 处（`src/engine/turn-action-phase.ts`×2、`src/engine/turn-manager.ts`×2、`src/engine/turn-start-phase.ts`×2 等 7 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_variant-text-data.ts`×2）；登记：否
- 夏侯渊（xiahouyuan） · `xiahouyuan_shensu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：可选一至两项：①跳过判定和摸牌阶段；②跳过出牌阶段弃一张装备牌。每选一项视为对一名角色使用一张无距离限制的【杀】。
  - 引用：实现 9 处（`src/engine/turn-action-phase.ts`×2、`src/engine/turn-manager.ts`×2、`src/engine/turn-start-phase.ts`×2 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

### 设变（xiahouyuan_shebian）

- 界夏侯渊（xiahouyuan_jie） · `xiahouyuan_shebian`（被动技（passive）；on_hp_changed）
  - 权威描述：当你翻面时，你可以移动场上一张装备牌。
  - 引用：实现 4 处（`src/engine/game-actions/respond-tail.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zero-assert.ts`×2）；登记：否
- 文本一致性：一致

### 整辎（xiahouyuan_zhengzi）

- 界夏侯渊（xiahouyuan_jie） · `xiahouyuan_zhengzi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：回合结束时，若你于本回合造成了大于等于X点伤害（X为你的体力值），你可以回复1点体力并复原武将牌。
  - 引用：实现 3 处（`src/engine/game-actions/xiahouyuan-jie-skills.ts`×3）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-guojia-mou.ts`×2、`checks/engine/_checks-spec-optional-2.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（夏侯渊、界夏侯渊）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 神速**（夏侯渊、界夏侯渊）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 神速**（夏侯渊、界夏侯渊）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **结算 · 神速**（夏侯渊、界夏侯渊）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 神速**（夏侯渊、界夏侯渊）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **代价 · 神速**（界夏侯渊）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 神速**（界夏侯渊）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **时机 · 设变**（界夏侯渊）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 设变**（界夏侯渊）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **时机 · 整辎**（界夏侯渊）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **回复 · 整辎**（界夏侯渊）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 夏侯渊（xiahouyuan）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / wei
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：神速（`xiahouyuan_shensu`）

### 界夏侯渊（xiahouyuan_jie）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：界（基武将：夏侯渊（xiahouyuan））
- 技能：神速（`xiahouyuan_jie_shensu`）、设变（`xiahouyuan_shebian`）、整辎（`xiahouyuan_zhengzi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xiahouyuan
```
