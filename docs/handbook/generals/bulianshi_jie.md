---
schema: 3
id: bulianshi_jie
name: 界步练师
status: auto-draft
sourceHash: 75c3c3f961891d6d9135735f237e1e9b7908161ced779af16b90cf070795f40f
---

# 界步练师（bulianshi_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界步练师（bulianshi_jie）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`75c3c3f96189`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 安恤**：「安恤」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **发动时机 · 安恤**：「安恤」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **使用时机 · 追忆**：「追忆」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **补牌分配 · 追忆**：「追忆」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界步练师（bulianshi_jie） | 3 / female / wu | `brawl` | 牌差 / 多摸牌 | 安恤、追忆 | auto-draft |

## 技能组与差异

### 安恤（bulianshi_anxu）

- 界步练师（bulianshi_jie） · `bulianshi_anxu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以获得两名角色各一张牌。然后你展示一张牌并交给其中手牌较少的角色，若不为♠，你摸一张牌。
  - 引用：实现 4 处（`src/engine/game-actions/card-play-tail.ts`×3、`src/engine/game-actions/skill-use.ts`×1）；AI 5 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-zero-assert.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2）；登记：否
- 文本一致性：一致

### 追忆（bulianshi_zhuiyi）

- 界步练师（bulianshi_jie） · `bulianshi_zhuiyi`（限定技（limited）；回合结束时（on_turn_end））
  - 权威描述：限定技，结束阶段，你可令一名其他角色摸三张牌并回复1点体力。然后你死亡时，可以对其再次发动本技能。
  - 引用：实现 8 处（`src/engine/turn-end-phase.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/bulianshi-skills.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-skills-1b.ts`×7、`checks/engine/_limited-offer-check.ts`×2、`checks/engine/_checks-ai.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界步练师）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 安恤**（界步练师）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 安恤**（界步练师）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 追忆**（界步练师）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 追忆**（界步练师）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 追忆**（界步练师）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **回复 · 追忆**（界步练师）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界步练师（bulianshi_jie）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：安恤（`bulianshi_anxu`）、追忆（`bulianshi_zhuiyi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=bulianshi_jie
```
