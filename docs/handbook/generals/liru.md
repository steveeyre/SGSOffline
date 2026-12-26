---
schema: 3
id: liru
name: 界李儒
status: auto-draft
sourceHash: 96c09ec27ca5f097eea3d5f7b6eead3a7765bcc4571de953b3f629fe577c8466
---

# 界李儒（liru）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界李儒（liru）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：15（变体（界）；长文本技能：灭计）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`96c09ec27ca5`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 灭计**：「灭计」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **判定与控顶 · 灭计**：「灭计」的判定/控顶策略：什么时候改判或控顶，哪些判定值得交牌？
- [ ] **卖血安全线 · 焚城**：「焚城」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **使用时机 · 焚城**：「焚城」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界李儒（liru） | 3 / male / qun | `brawl` | 直伤 / 技能直伤 | 绝策、灭计、焚城 | auto-draft |

## 技能组与差异

### 绝策（liru_juece）

- 界李儒（liru） · `liru_juece`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以对一名本回合失去过牌的其他角色造成1点伤害。
  - 引用：实现 3 处（`src/engine/turn-end-phase.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_checks-spec-optional-13.ts`×1、`checks/engine/_checks-zero-assert.ts`×1）；登记：否
- 文本一致性：一致

### 灭计（liru_mieji）

- 界李儒（liru） · `liru_mieji`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以将一张黑色锦囊牌置于牌堆顶并选择一名有牌的其他角色，然后你令其选择一项：1.交给你一张锦囊牌（没有锦囊牌不可选择此项）；2.依次弃置两张非锦囊牌（没有非锦囊牌不可选择此项；不足则只需弃置一张）。
  - 引用：实现 10 处（`src/engine/game-actions/skill-use.ts`×5、`src/engine/game-actions/options.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×2 等 4 个文件）；AI 7 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-skill-option.ts`×1 等 4 个文件）；检查 4 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai.ts`×1、`checks/engine/_checks-spec-optional-50.ts`×1）；登记：否
- 文本一致性：一致

### 焚城（liru_fencheng）

- 界李儒（liru） · `liru_fencheng`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可以令所有其他角色依次选择一项：1.弃置至少X张牌（X为上一名此技能的目标因此弃置的牌数+1）；2.受到2点火焰伤害。
  - 引用：实现 8 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/general-meta.ts`×2、`src/engine/game-actions/options.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-zero-assert.ts`×4、`checks/engine/_checks-spec-optional-50.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界李儒）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 绝策**（界李儒）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 灭计**（界李儒）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 灭计**（界李儒）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 灭计**（界李儒）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 灭计**（界李儒）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 焚城**（界李儒）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 焚城**（界李儒）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 焚城**（界李儒）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **代价 · 焚城**（界李儒）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界李儒（liru）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：绝策（`liru_juece`）、灭计（`liru_mieji`）、焚城（`liru_fencheng`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liru
```
