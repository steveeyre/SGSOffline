---
schema: 3
id: wangji
name: 王基 / 界王基
status: auto-draft
sourceHash: b8f5f441276b607f0b6046b94c2a36021e2f19d852d9856c5d46e7fdcd865863
---

# 王基 / 界王基（wangji）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：王基（wangji）、界王基（wangji_jie）
- 定位：牌差 / 利用废牌
- 合并形态数：2
- 审校优先级：7（变体（界））
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`b8f5f441276b`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「奇制、进趋」上的文本/数值不同（涉及 界王基、王基）：哪些操作可共用、哪些必须按形态分开？
- [ ] **代价取舍 · 奇制**：「奇制」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 奇制**：「奇制」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **代价取舍 · 进趋**：「进趋」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 进趋**：「进趋」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 王基（wangji） | 3 / male / wei | `balance_ext` | 牌差 / 利用废牌 | 奇制、进趋 | auto-draft |
| 界王基（wangji_jie） | 3 / male / wei | `brawl` | 牌差 / 利用废牌 | 奇制、进趋 | auto-draft |

## 技能组与差异

### 奇制（wangji_qizhi）

- 界王基（wangji_jie） · `wangji_jie_qizhi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用牌指定目标后，你可以令你与一名非目标角色依次弃置一张牌，然后各摸一张牌。
  - 引用：实现 11 处（`src/engine/game-actions/card-play.ts`×3、`src/engine/game-actions/wangji-jie-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×2 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-wangji-jie.ts`×3、`checks/engine/_checks-spec-optional-17.ts`×2、`checks/engine/_checks-spec-optional-41.ts`×2 等 4 个文件）；登记：否
- 王基（wangji） · `wangji_qizhi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你于回合内使用一张非装备牌指定目标后，你可以弃置不是此牌目标的一名角色的一张牌，然后该角色摸一张牌。
  - 引用：实现 5 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-41.ts`×2、`checks/engine/_checks-wangji-jie.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 进趋（wangji_jinqu）

- 界王基（wangji_jie） · `wangji_jie_jinqu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以选择一名本回合弃置过非伤害牌的其他角色，对其依次使用弃牌堆中本回合弃置的伤害牌；否则你摸等同这些牌数张牌。
  - 引用：实现 11 处（`src/engine/game-actions/wangji-jie-skills.ts`×4、`src/engine/turn-end-phase.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-spec-optional-4.ts`×1、`checks/engine/_checks-spec-optional-5.ts`×1 等 5 个文件）；登记：是
- 王基（wangji） · `wangji_jinqu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以摸两张牌，然后将手牌弃置至X张（X为你本回合发动“奇制”的次数）。
  - 引用：实现 6 处（`src/engine/turn-end-phase.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm-cases.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-4.ts`×1、`checks/engine/_skill-confirm-policy.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（王基、界王基）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 奇制**（王基、界王基）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 奇制**（王基、界王基）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 进趋**（王基、界王基）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 进趋**（王基、界王基）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 王基（wangji）

- 定位：牌差 / 利用废牌
- 体力/性别/势力：3 / male / wei
- 将池：`balance_ext`
- 变体关系：无
- 副标签：额外摸牌
- 技能：奇制（`wangji_qizhi`）、进趋（`wangji_jinqu`）

### 界王基（wangji_jie）

- 定位：牌差 / 利用废牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：界（基武将：王基（wangji））
- 副标签：额外摸牌
- 技能：奇制（`wangji_jie_qizhi`）、进趋（`wangji_jie_jinqu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangji
```
