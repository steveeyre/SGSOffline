---
schema: 3
id: simayi_shen
name: 神司马懿
status: auto-draft
sourceHash: 4166e58fac7e6604e829c7b6efdabe1b85d43fa57864e5063b9a4cd5399a392d
---

# 神司马懿（simayi_shen）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：神司马懿（simayi_shen）
- 定位：牌差 / 需牌
- 合并形态数：1
- 审校优先级：15（变体（神）；无检查引用：忍戒；无检查引用：拜印）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`4166e58fac7e`
- 同族其他技能组（技能组不同，不合并）：[司马懿 / 司马懿-竞（simayi）](../generals/simayi&simayi_jing.md)、[闪司马懿（simayi_shan）](../generals/simayi_shan.md)、[SP司马懿（simayi_sp）](../generals/simayi_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 忍戒**：「忍戒」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 忍戒**：「忍戒」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 神司马懿（simayi_shen） | 4 / male / wei | `brawl` | 牌差 / 需牌 | 忍戒、拜印、连破 | auto-draft |

## 技能组与差异

### 忍戒（simayi_shen_renjie）

- 神司马懿（simayi_shen） · `simayi_shen_renjie`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，当你受到伤害后，或于弃牌阶段弃置手牌后，你获得X个“忍”（X为伤害值或弃置的手牌数）。
  - 引用：实现 2 处（`src/engine/game-actions/simayi-shen-skills.ts`×1、`src/engine/turn-discard-phase.ts`×1）；AI 3 处（`src/engine/ai-damage.ts`×2、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 拜印（simayi_shen_baiyin）

- 神司马懿（simayi_shen） · `simayi_shen_baiyin`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若“忍”的数量不小于4，你减1点体力上限，然后获得技能“极略”。
  - 引用：实现 1 处（`src/engine/turn-start-phase.ts`×1）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 连破（simayi_shen_lianpo）

- 神司马懿（simayi_shen） · `simayi_shen_lianpo`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：一名角色的回合结束时，若你本回合杀死过角色，你可以执行一个额外的回合。
  - 引用：实现 5 处（`src/engine/turn-advance.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/special.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-2b.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（神司马懿）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 忍戒**（神司马懿）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 忍戒**（神司马懿）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 拜印**（神司马懿）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 连破**（神司马懿）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 神司马懿（simayi_shen）

- 定位：牌差 / 需牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：神（基武将：司马懿（simayi））
- 副标签：控制/限制出牌、额外摸牌、收割残血
- 技能：忍戒（`simayi_shen_renjie`）、拜印（`simayi_shen_baiyin`）、连破（`simayi_shen_lianpo`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=simayi_shen
```
