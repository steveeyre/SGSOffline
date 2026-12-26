---
schema: 3
id: caoang
name: 曹昂
status: auto-draft
sourceHash: 4f120635e3479eb010d8fbc18df1938d6a4378e7e10d1a92f28da44b73a31e1f
---

# 曹昂（caoang）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：曹昂（caoang）
- 定位：防御 / 团队防御
- 合并形态数：1
- 审校优先级：2
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`4f120635e347`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 慷忾**：「慷忾」的给牌/分配目标：给谁、给什么、自己至少留几张？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 曹昂（caoang） | 4 / male / wei | `brawl` | 防御 / 团队防御 | 慷忾 | auto-draft |

## 技能组与差异

### 慷忾（caoang_kangkai）

- 曹昂（caoang） · `caoang_kangkai`（被动技（passive）；on_used_as_target）
  - 权威描述：当一名角色成为【杀】的目标后，若你与其距离1以内，你可以摸一张牌，然后交给其一张牌并展示之。若此牌为装备牌，该角色可以使用此牌。
  - 引用：实现 7 处（`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm-cases.ts`×1 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_checks-skills-1b.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（曹昂）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 慷忾**（曹昂）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **目标 · 慷忾**（曹昂）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 曹昂（caoang）

- 定位：防御 / 团队防御
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：慷忾（`caoang_kangkai`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caoang
```
