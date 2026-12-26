---
schema: 3
id: zhangsong_jie
name: 界张松
status: auto-draft
sourceHash: 8825bf0526716923f298949df0c4d96ad2df2b843eb796109c8e84b789500deb
---

# 界张松（zhangsong_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界张松（zhangsong_jie）
- 定位：辅助 / 主动补牌
- 合并形态数：1
- 审校优先级：7（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`8825bf052671`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 强识**：「强识」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **给牌目标 · 献图**：「献图」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **卖血安全线 · 献图**：「献图」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界张松（zhangsong_jie） | 3 / male / shu | `brawl` | 辅助 / 主动补牌 | 强识、献图 | auto-draft |

## 技能组与差异

### 强识（zhangsong_qiangshi）

- 界张松（zhangsong_jie） · `zhangsong_qiangshi`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以观看一名其他角色的手牌并展示其中一张牌，然后你本阶段使用此类别的牌后可摸一张牌。
  - 引用：实现 11 处（`src/engine/turn-action-phase.ts`×4、`src/engine/game-actions/respond-target-pick.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 7 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-38.ts`×2、`checks/engine/_checks-skills-1.ts`×1）；登记：否
- 文本一致性：一致

### 献图（zhangsong_xiantu）

- 界张松（zhangsong_jie） · `zhangsong_xiantu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：其他角色出牌阶段开始时，你可以摸至多两张牌，然后交给其等量的牌。此阶段结束时，若其造成伤害小于你以此法交给其的牌数，你失去1点体力。
  - 引用：实现 6 处（`src/engine/game-state.ts`×2、`src/engine/turn-action-phase.ts`×2、`src/engine/game-actions/options.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-47.ts`×2、`checks/engine/_checks-preselect-options.ts`×1、`checks/engine/_checks-skills-1.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界张松）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **风险**（界张松）：卖血标签：确认这一下不会直接进入对手斩杀线；有桃/救兵时再考虑吃伤害换收益。
- **时机 · 强识**（界张松）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 献图**（界张松）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **代价 · 献图**（界张松）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界张松（zhangsong_jie）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：卖血
- 技能：强识（`zhangsong_qiangshi`）、献图（`zhangsong_xiantu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangsong_jie
```
