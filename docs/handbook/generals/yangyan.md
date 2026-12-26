---
schema: 3
id: yangyan
name: 杨艳
status: auto-draft
sourceHash: 8e1abf36edc7d7efd50a8a36dcd8fb278854d65e6b5dac622aa2a521725ee0d6
---

# 杨艳（yangyan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：杨艳（yangyan）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：8
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`8e1abf36edc7`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 选备**：「选备」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 选备**：「选备」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **转化优先级 · 娴婉**：「娴婉」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 杨艳（yangyan） | 3 / female / wei | `brawl` | 牌差 / 多摸牌 | 选备、娴婉 | auto-draft |

## 技能组与差异

### 选备（yangyan_xuanbei）

- 杨艳（yangyan） · `yangyan_xuanbei`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择一名其他角色区域内的一张牌，令其将此牌当无距离限制的【杀】对你使用。然后若此【杀】未对你造成伤害，则你摸一张牌，否则你摸两张牌。
  - 引用：实现 2 处（`src/engine/game-actions/skill-resolve.ts`×2）；AI 4 处（`src/engine/local-ai-play-tail.ts`×3、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-4.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/repo/_skill-buttons-check.ts`×1）；登记：是
- 文本一致性：一致

### 娴婉（yangyan_xianwan）

- 杨艳（yangyan） · `yangyan_xianwan`（被动技（passive）；on_used_as_target）
  - 权威描述：当你需要使用【杀】／【闪】时，若你横置/未横置，你可以重置/横置你的武将牌，视为使用之。
  - 引用：实现 8 处（`src/engine/game-actions/respond.ts`×2、`src/engine/ai-respond/dodge-or-aoe.ts`×1、`src/engine/ai-respond/slash-or-aoe.ts`×1 等 7 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-4.ts`×2）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（杨艳）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 选备**（杨艳）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 选备**（杨艳）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 选备**（杨艳）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 娴婉**（杨艳）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **联动 · 娴婉**（杨艳）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **结算 · 娴婉**（杨艳）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 杨艳（yangyan）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：无
- 副标签：条件视为【闪】、牌差/拆牌
- 技能：选备（`yangyan_xuanbei`）、娴婉（`yangyan_xianwan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yangyan
```
