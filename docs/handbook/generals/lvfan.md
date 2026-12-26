---
schema: 3
id: lvfan
name: 吕范
status: auto-draft
sourceHash: 21eee4286c7d8a48b03bd40644eb4e02c5ad162d59325caf64c299cb87da9494
---

# 吕范（lvfan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：吕范（lvfan）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`21eee4286c7d`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 调度**：「调度」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **发动时机 · 调度**：「调度」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **卖血安全线 · 典财**：「典财」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 吕范（lvfan） | 3 / male / wu | `brawl` | 牌差 / 多摸牌 | 调度、典财 | auto-draft |

## 技能组与差异

### 调度（lvfan_diaodu）

- 吕范（lvfan） · `lvfan_diaodu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段开始时，你可以获得距离1以内的一名角色装备区里的一张牌，将此牌交给另一名角色，然后该角色可以使用此牌。若其使用，则你摸一张牌，否则其摸一张牌。
  - 引用：实现 9 处（`src/engine/game-actions/skill-asks.ts`×4、`src/engine/game-actions/skill-response.ts`×2、`src/engine/turn-action-phase.ts`×2 等 4 个文件）；AI 3 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-skills-3.ts`×7、`checks/engine/_checks-spec-optional-12.ts`×2、`checks/engine/_checks-spec-optional-11.ts`×1）；登记：否
- 文本一致性：一致

### 典财（lvfan_diancai）

- 吕范（lvfan） · `lvfan_diancai`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：其他角色的出牌阶段结束时，若你本阶段失去过至少体力值数张牌，你可以将手牌摸至体力上限（至多摸至五）。若如此做，你可以发动一次“调度”。
  - 引用：实现 5 处（`src/engine/turn-manager.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-asks.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-3.ts`×3、`checks/engine/_checks-spec-optional-11.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（吕范）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 调度**（吕范）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **目标 · 调度**（吕范）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 典财**（吕范）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 吕范（lvfan）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：无
- 副标签：额外摸牌
- 技能：调度（`lvfan_diaodu`）、典财（`lvfan_diancai`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lvfan
```
