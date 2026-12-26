---
schema: 3
id: luji
name: 陆绩
status: auto-draft
sourceHash: 755655da3d33f539331d01929b2ae7765b49c0b737cdf8c4c8d7313fd362753a
---

# 陆绩（luji）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：陆绩（luji）
- 定位：防御 / 团队防御
- 合并形态数：1
- 审校优先级：6
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`755655da3d33`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 怀橘**：「怀橘」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 怀橘**：「怀橘」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **卖血安全线 · 遗礼**：「遗礼」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 陆绩（luji） | 3 / male / wu | `brawl` | 防御 / 团队防御 | 怀橘、遗礼、整论 | auto-draft |

## 技能组与差异

### 怀橘（luji_huaiyu）

- 陆绩（luji） · `luji_huaiyu`（被动技（passive）；on_game_start）
  - 权威描述：游戏开始时，你获得3个“橘”标记。（有“橘”的角色受到伤害时，其可以防止此伤害，然后移去一个“橘”；有“橘”的角色摸牌阶段额外摸一张牌）。
  - 引用：实现 3 处（`src/engine/game-actions/game-start.ts`×1、`src/engine/game-actions/luji-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/modes/_checks-oddity.ts`×3）；登记：否
- 文本一致性：一致

### 遗礼（luji_yili）

- 陆绩（luji） · `luji_yili`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以失去1点体力或移去1个“橘”，令一名其他角色获得“橘”。
  - 引用：实现 8 处（`src/engine/game-actions/options.ts`×2、`src/engine/turn-action-phase.ts`×2、`src/engine/activation-preselect.ts`×1 等 6 个文件）；AI 3 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-spec-optional-2.ts`×1）；登记：否
- 文本一致性：一致

### 整论（luji_zhenglun）

- 陆绩（luji） · `luji_zhenglun`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段开始时，若你的“橘”数量小于你的体力上限，你可以跳过此阶段并获得一个“橘”，然后将手牌摸至X（X为“橘”的数量）。
  - 引用：实现 7 处（`src/engine/turn-phase-flow.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/luji-skills.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-spec-optional-48.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（陆绩）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 怀橘**（陆绩）：触发时机 on_game_start：确认触发条件与是否值得发动，别错过响应窗口。
- **边界 · 怀橘**（陆绩）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 遗礼**（陆绩）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 遗礼**（陆绩）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **时机 · 整论**（陆绩）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 陆绩（luji）

- 定位：防御 / 团队防御
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：怀橘（`luji_huaiyu`）、遗礼（`luji_yili`）、整论（`luji_zhenglun`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luji
```
