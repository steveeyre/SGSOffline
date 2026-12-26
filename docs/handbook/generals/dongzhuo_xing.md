---
schema: 3
id: dongzhuo_xing
name: 星董卓
status: auto-draft
sourceHash: 4790345758d2d50f48b62fd92473ff37e6618c8af46ff33f867fedb7768128a6
---

# 星董卓（dongzhuo_xing）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：星董卓（dongzhuo_xing）
- 定位：牌差 / 破坏手牌
- 合并形态数：1
- 审校优先级：16（长文本技能：雄进；长文本技能：暴袭）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`4790345758d2`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 雄进**：「雄进」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 雄进**：「雄进」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 星董卓（dongzhuo_xing） | 4 / male / qun | `brawl` | 牌差 / 破坏手牌 | 雄进、镇边、暴袭 | auto-draft |

## 技能组与差异

### 雄进（dongzhuo_xing_xiongjin）

- 星董卓（dongzhuo_xing） · `dongzhuo_xing_xiongjin`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：每轮各限一次，①出牌阶段开始时，你可以摸X张牌（X为你已损失的体力值，至少为1且至多为3），然后本回合的弃牌阶段开始时，你弃置所有非基本牌。②其他角色的出牌阶段开始时，你可以令其摸X张牌（X为你已损失的体力值，至少为1且至多为3），然后本回合的弃牌阶段开始时，其弃置所有基本牌。
  - 引用：实现 4 处（`src/engine/game-actions/skill-asks-branches.ts`×2、`src/engine/game-actions/skill-hooks.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-4.ts`×1）；登记：否
- 文本一致性：一致

### 镇边（dongzhuo_xing_zhenbian）

- 星董卓（dongzhuo_xing） · `dongzhuo_xing_zhenbian`（锁定技（locked）；弃牌阶段（on_discard））
  - 权威描述：锁定技，①你的手牌上限等于你的体力上限。②当有牌不因使用置入弃牌堆时，你记录这些牌的花色，然后若你记录了四种花色且体力上限小于8，你清除记录的花色并加1点体力上限。
  - 引用：实现 2 处（`src/engine/game-actions/skill-core.ts`×1、`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-4.ts`×1）；登记：否
- 文本一致性：一致

### 暴袭（dongzhuo_xing_baoxi）

- 星董卓（dongzhuo_xing） · `dongzhuo_xing_baoxi`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：每轮各限一次，①当一次性至少两张基本牌进入弃牌堆后，你可以减1点体力上限，将一张手牌当【决斗】使用。②当一次性至少两张非基本牌进入弃牌堆后，你可以减1点体力上限，将一张手牌当不计入次数限制的【杀】使用。
  - 引用：实现 5 处（`src/engine/game-actions/skill-core.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/skill-asks-branches.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_legal-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（星董卓）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **风险**（星董卓）：3 血无防侧写：前期优先保命与留【闪】/防具，不要把自己当肉盾。
- **时机 · 雄进**（星董卓）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **次数 · 雄进**（星董卓）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 雄进**（星董卓）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · 镇边**（星董卓）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 镇边**（星董卓）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **留牌 · 镇边**（星董卓）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 暴袭**（星董卓）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 暴袭**（星董卓）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 星董卓（dongzhuo_xing）

- 定位：牌差 / 破坏手牌
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 副标签：额外摸牌、直伤/决斗、菜刀/多刀、3血无防
- 技能：雄进（`dongzhuo_xing_xiongjin`）、镇边（`dongzhuo_xing_zhenbian`）、暴袭（`dongzhuo_xing_baoxi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dongzhuo_xing
```
