---
schema: 3
id: zhugeliang
name: 诸葛亮 / 界诸葛亮
status: auto-draft
sourceHash: 3d2dee4b845b19086c7c99859ff88a32e508eaa13cfce8ee1d4497ad3d1c60fe
---

# 诸葛亮 / 界诸葛亮（zhugeliang）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：诸葛亮（zhugeliang）、界诸葛亮（zhugeliang_jie）
- 定位：控制 / 控制判定
- 合并形态数：2
- 审校优先级：7（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`3d2dee4b845b`
- 同族其他技能组（技能组不同，不合并）：[SP诸葛亮（zhugeliang_sp）](../generals/zhugeliang_sp.md)、[势诸葛亮（zhugeliang_shi）](../generals/zhugeliang_shi.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「观星」上的文本/数值不同（涉及 诸葛亮、界诸葛亮）：哪些操作可共用、哪些必须按形态分开？
- [ ] **判定与控顶 · 观星**：「观星」的判定/控顶策略：什么时候改判或控顶，哪些判定值得交牌？
- [ ] **发动时机 · 观星**：「观星」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 诸葛亮（zhugeliang） | 3 / male / shu | `classic2013`、`balance`、`balance_ext` | 控制 / 控制判定 | 观星、空城 | auto-draft |
| 界诸葛亮（zhugeliang_jie） | 3 / male / shu | `brawl` | 控制 / 控制判定 | 观星、空城 | auto-draft |

## 技能组与差异

### 观星（zhugeliang_guanxing）

- 诸葛亮（zhugeliang） · `zhugeliang_guanxing`（主动技（active）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，观看牌堆顶X张牌（X为存活角色数，最多5），以任意顺序置于牌堆顶或底。
  - 引用：实现 6 处（`src/engine/turn-start-phase.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_checks-skills-10.ts`×2、`checks/engine/_checks-skills-1.ts`×1 等 4 个文件）；登记：否
- 界诸葛亮（zhugeliang_jie） · `zhugeliang_jie_guanxing`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以观看牌堆顶的五张牌（当存活角色数小于4时改为三张），然后将这些牌以任意顺序置于牌堆顶或牌堆底。若你将这些牌均置于牌堆底，你可以于结束阶段再次“观星”。
  - 引用：实现 7 处（`src/engine/turn-start-phase.ts`×6、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-engine-rules.ts`×4、`checks/engine/_checks-skills-10.ts`×2、`checks/engine/_variant-text-data.ts`×2 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 空城（zhugeliang_kongcheng）

- 诸葛亮（zhugeliang）、界诸葛亮（zhugeliang_jie） · `zhugeliang_kongcheng`（锁定技（locked）；on_used_as_target）
  - 权威描述：锁定技，若你没有手牌，你不能成为【杀】或【决斗】的目标。
  - 引用：实现 7 处（`src/engine/general-meta.ts`×4、`src/engine/general-playbook.ts`×1、`src/engine/hand-tendency.ts`×1 等 4 个文件）；AI 10 处（`src/engine/ai-respond-helpers.ts`×2、`src/engine/ai-synergy.ts`×2、`src/engine/local-ai-play-tail.ts`×2 等 7 个文件）；检查 5 处（`checks/engine/_checks-ai-b.ts`×2、`checks/engine/_import-guard-check.ts`×2、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（诸葛亮、界诸葛亮）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 观星**（诸葛亮、界诸葛亮）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **机制 · 空城**（诸葛亮、界诸葛亮）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **复用 · 空城**（诸葛亮）：与 界诸葛亮 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **复用 · 空城**（界诸葛亮）：与 诸葛亮 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。

## 形态详情

### 诸葛亮（zhugeliang）

- 定位：控制 / 控制判定
- 体力/性别/势力：3 / male / shu
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：观星（`zhugeliang_guanxing`）、空城（`zhugeliang_kongcheng`）

### 界诸葛亮（zhugeliang_jie）

- 定位：控制 / 控制判定
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：界（基武将：诸葛亮（zhugeliang））
- 技能：观星（`zhugeliang_jie_guanxing`）、空城（`zhugeliang_kongcheng`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugeliang
```
