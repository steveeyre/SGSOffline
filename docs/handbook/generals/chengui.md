---
schema: 3
id: chengui
name: 陈珪
status: auto-draft
sourceHash: d197df7ceca1f307b8e9931c28467c82b5fb372963b623d41fe0ce4a84045069
---

# 陈珪（chengui）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：陈珪（chengui）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`d197df7ceca1`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 营图**：「营图」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **使用时机 · 营图**：「营图」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **补牌分配 · 从势**：「从势」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 陈珪（chengui） | 3 / male / qun | `brawl` | 牌差 / 多摸牌 | 营图、从势 | auto-draft |

## 技能组与差异

### 营图（chengui_yingtu）

- 陈珪（chengui） · `chengui_yingtu`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：每回合限一次，当你距离1的其他角色于摸牌阶段外获得牌后，你可以获得该角色的一张牌，然后交给你的下家/上家一张牌。若以此法给出的牌为装备牌，获得牌的角色使用之。
  - 引用：实现 7 处（`src/engine/game-actions/skill-asks.ts`×2、`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-1.ts`×3、`checks/engine/_checks-spec-optional-21.ts`×2、`checks/engine/_legal-check.ts`×1）；登记：否
- 文本一致性：一致

### 从势（chengui_congshi）

- 陈珪（chengui） · `chengui_congshi`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当一名角色使用一张装备牌结算结束后，若其装备区里的牌数为全场最多的，你摸一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/card-play-tail.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-1.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（陈珪）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 营图**（陈珪）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **次数 · 营图**（陈珪）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 营图**（陈珪）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **机制 · 从势**（陈珪）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 陈珪（chengui）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 副标签：牌差/拆牌、牌差/偷牌、给牌
- 技能：营图（`chengui_yingtu`）、从势（`chengui_congshi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chengui
```
