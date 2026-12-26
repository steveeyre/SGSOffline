---
schema: 3
id: dongyun
name: 董允
status: auto-draft
sourceHash: b3cd82ea4d5104d10ca1613375ecd495fa66d449eafc9461787a6a3968f68d4e
---

# 董允（dongyun）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：董允（dongyun）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：4
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`b3cd82ea4d51`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 秉正**：「秉正」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **发动时机 · 秉正**：「秉正」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 董允（dongyun） | 3 / male / shu | `brawl` | 防御 / 团队保护 | 秉正、舍宴 | auto-draft |

## 技能组与差异

### 秉正（dongyun_bingzheng）

- 董允（dongyun） · `dongyun_bingzheng`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段结束时，你可以选择一名手牌数不等于体力值的角色并选择一项：1.令其弃置一张手牌；2.令其摸一张牌。然后若该角色的手牌数等于体力值，你摸一张牌，且可以交给其一张牌。
  - 引用：实现 7 处（`src/engine/game-actions/skill-use.ts`×5、`src/engine/game-actions/options.ts`×2）；AI 10 处（`src/engine/local-ai-play.ts`×8、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-ai-b.ts`×5、`checks/engine/_checks-spec-optional-50.ts`×1）；登记：否
- 文本一致性：一致

### 舍宴（dongyun_sheyan）

- 董允（dongyun） · `dongyun_sheyan`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为普通锦囊牌的目标时，你可以选择一名不为此牌唯一目标的角色，若其为此牌的目标，则此牌对其无效，否则其成为此牌的目标。
  - 引用：实现 8 处（`src/engine/game-actions/card-play-tricks.ts`×4、`src/engine/game-actions/respond-batch.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×2）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-otherwise.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（董允）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 秉正**（董允）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 秉正**（董允）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 舍宴**（董允）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **边界 · 舍宴**（董允）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 董允（dongyun）

- 定位：防御 / 团队保护
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：秉正（`dongyun_bingzheng`）、舍宴（`dongyun_sheyan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dongyun
```
