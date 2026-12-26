---
schema: 3
id: liuyan
name: 刘焉
status: auto-draft
sourceHash: f4bee6c1c42c1c627e5de74734bee4d492d8281d6ddbc51e2fc35f19f79c7524
---

# 刘焉（liuyan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：刘焉（liuyan）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：14（主公技模式差异）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`f4bee6c1c42c`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 图射**：「图射」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **发动时机 · 立牧**：「立牧」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **给牌目标 · 通绝**：「通绝」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **发动时机 · 通绝**：「通绝」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 刘焉（liuyan） | 3 / male / qun | `brawl` | 菜刀 / 多刀 | 图射、立牧、通绝 | auto-draft |

## 技能组与差异

### 图射（liuyan_tushe）

- 刘焉（liuyan） · `liuyan_tushe`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用非装备牌指定目标后，若你没有基本牌，你可以摸X张牌（X为此牌目标数）。
  - 引用：实现 5 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-asks.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-2.ts`×1）；登记：否
- 文本一致性：一致

### 立牧（liuyan_limu）

- 刘焉（liuyan） · `liuyan_limu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：①出牌阶段，你可以将一张♦牌当【乐不思蜀】对自己使用，并回复1点体力；②若你的判定区里有牌，你对你攻击范围内的其他角色使用牌无距离和次数限制。
  - 引用：实现 5 处（`src/engine/game-actions/skill-resolve.ts`×3、`src/engine/game-actions/base.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-2.ts`×2、`checks/engine/_legal-check.ts`×2）；登记：是
- 文本一致性：一致

### 通绝（liuyan_tongjue）

- 刘焉（liuyan） · `liuyan_tongjue`（主动技（active）；出牌阶段（主动）（active）；主公技）
  - 权威描述：主公技，出牌阶段限一次，你可以将若干张手牌交给等量的其他群势力角色各一张，若如此做，于此回合内不能选择这些角色为你使用牌的目标。
  - 引用：实现 1 处（`src/engine/game-actions/zhugeguo-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-brawl-state.ts`×5、`checks/engine/_checks-ai-b.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（刘焉）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 图射**（刘焉）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 立牧**（刘焉）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 立牧**（刘焉）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **目标 · 立牧**（刘焉）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **回复 · 立牧**（刘焉）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 通绝**（刘焉）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 通绝**（刘焉）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **模式 · 通绝**（刘焉）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 刘焉（liuyan）

- 定位：菜刀 / 多刀
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：图射（`liuyan_tushe`）、立牧（`liuyan_limu`）、通绝（`liuyan_tongjue`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liuyan
```
