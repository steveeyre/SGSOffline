---
schema: 3
id: yufan
name: 虞翻 / 界虞翻
status: auto-draft
sourceHash: 840f78f87d7956080cf2e8770a67d380ee5227f16e1a7a7e2b4082c2e3b74568
---

# 虞翻 / 界虞翻（yufan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：虞翻（yufan）、界虞翻（yufan_jie）
- 定位：牌差 / 利用废牌；直伤 / 技能直伤
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`840f78f87d79`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「纵玄、直言」上的文本/数值不同（涉及 界虞翻、虞翻）：哪些操作可共用、哪些必须按形态分开？
- [ ] **判定与控顶 · 纵玄**：「纵玄」的判定/控顶策略：什么时候改判或控顶，哪些判定值得交牌？
- [ ] **代价取舍 · 纵玄**：「纵玄」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **卖血安全线 · 直言**：「直言」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 直言**：「直言」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 虞翻（yufan） | 3 / male / wu | `balance`、`balance_ext` | 牌差 / 利用废牌 | 纵玄、直言 | auto-draft |
| 界虞翻（yufan_jie） | 3 / male / wu | `brawl` | 直伤 / 技能直伤 | 纵玄、直言 | auto-draft |

## 技能组与差异

### 纵玄（yufan_zongxuan）

- 界虞翻（yufan_jie） · `yufan_jie_zongxuan`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当你距离1以内角色的牌每回合第一次因弃置而置入弃牌堆时，你可以将其中任意张牌置于牌堆顶。
  - 引用：实现 7 处（`src/engine/game-actions/damage-triggers.ts`×5、`src/engine/game-actions/respond-target-pick.ts`×2）；AI 4 处（`src/engine/ai-respond-skill-pick.ts`×2、`src/engine/local-ai.ts`×2）；检查 17 处（`checks/engine/_checks-skills-1b.ts`×11、`checks/engine/_checks-skills-2.ts`×4、`checks/engine/_variant-text-data.ts`×2）；登记：否
- 虞翻（yufan） · `yufan_zongxuan`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当你的牌因弃置而置入弃牌堆时，你可以将其中若干张牌置于牌堆顶。
  - 引用：实现 3 处（`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×1）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-1b.ts`×5、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 直言（yufan_zhiyan）

- 界虞翻（yufan_jie） · `yufan_jie_zhiyan`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：你距离1以内角色的结束阶段，你可以令一名角色摸一张牌并展示之，若此牌为装备牌，则其使用此牌并回复1点体力，否则若其体力值不等于你，其失去1点体力。
  - 引用：实现 12 处（`src/engine/game-actions/respond-target-pick.ts`×5、`src/engine/turn-end-phase.ts`×5、`src/engine/game-actions/respond-confirm.ts`×2）；AI 4 处（`src/engine/ai-respond-targets.ts`×2、`src/engine/local-ai.ts`×2）；检查 5 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-core.ts`×1、`checks/engine/_checks-otherwise.ts`×1 等 4 个文件）；登记：否
- 虞翻（yufan） · `yufan_zhiyan`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以令一名角色摸一张牌并展示之，若此牌为装备牌，其使用此牌并回复1点体力。
  - 引用：实现 5 处（`src/engine/game-actions/respond-target-pick.ts`×2、`src/engine/turn-end-phase.ts`×2、`src/engine/game-actions/respond-confirm.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-core.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（虞翻）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 纵玄**（虞翻、界虞翻）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 纵玄**（虞翻、界虞翻）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 直言**（虞翻、界虞翻）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **回复 · 直言**（虞翻、界虞翻）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **定位**（界虞翻）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **次数 · 纵玄**（界虞翻）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 纵玄**（界虞翻）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **代价 · 直言**（界虞翻）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **目标 · 直言**（界虞翻）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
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

### 虞翻（yufan）

- 定位：牌差 / 利用废牌
- 体力/性别/势力：3 / male / wu
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：纵玄（`yufan_zongxuan`）、直言（`yufan_zhiyan`）

### 界虞翻（yufan_jie）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：界（基武将：虞翻（yufan））
- 技能：纵玄（`yufan_jie_zongxuan`）、直言（`yufan_jie_zhiyan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yufan
```
