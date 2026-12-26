---
schema: 3
id: chenlin_mou
name: 谋陈琳
status: auto-draft
sourceHash: 73e35206c6fee15f4498c8676ed267ff39e0818b8a8fb35f1bd0ca46aca51030
---

# 谋陈琳（chenlin_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋陈琳（chenlin_mou）
- 定位：牌差 / 偷牌
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`73e35206c6fe`
- 同族其他技能组（技能组不同，不合并）：[陈琳（chenlin）](../generals/chenlin.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 邀作**：「邀作」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **卖血安全线 · 邀作**：「邀作」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋陈琳（chenlin_mou） | 3 / male / qun | `brawl` | 牌差 / 偷牌 | 邀作、撰文 | auto-draft |

## 技能组与差异

### 邀作（chenlin_mou_yaozuo）

- 谋陈琳（chenlin_mou） · `chenlin_mou_yaozuo`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令所有其他角色选择是否交给你一张牌（你以此法获得的牌不计入手牌上限）。选择不交给你牌的角色本回合下一次受到你造成的伤害+1。然后你对一名其他角色发动一次“撰文”。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1、`src/engine/game-state.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-five-new-generals.ts`×3）；登记：否
- 文本一致性：一致

### 撰文（chenlin_mou_zhuanwen）

- 谋陈琳（chenlin_mou） · `chenlin_mou_zhuanwen`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以展示牌堆顶的X张牌（X为你的手牌数，至多为5）并选择一项对一名角色执行：1.对其使用其中的伤害牌（无距离次数限制）；2.令其获得其中的非伤害牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-five-new-generals.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋陈琳）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 邀作**（谋陈琳）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 邀作**（谋陈琳）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 邀作**（谋陈琳）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **时机 · 撰文**（谋陈琳）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **目标 · 撰文**（谋陈琳）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋陈琳（chenlin_mou）

- 定位：牌差 / 偷牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：谋（基武将：陈琳（chenlin））
- 技能：邀作（`chenlin_mou_yaozuo`）、撰文（`chenlin_mou_zhuanwen`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chenlin_mou
```
