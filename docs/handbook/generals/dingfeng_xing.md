---
schema: 3
id: dingfeng_xing
name: 星丁奉
status: auto-draft
sourceHash: 567abbc436ca61da3ae8a2a5b693d61b95df7c82e56d16b27d4e5b8beed95dc4
---

# 星丁奉（dingfeng_xing）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：星丁奉（dingfeng_xing）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：11（长文本技能：荡尘；无检查引用：翦羽）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`567abbc436ca`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 荡尘**：「荡尘」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **发动时机 · 荡尘**：「荡尘」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 翦羽**：「翦羽」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 星丁奉（dingfeng_xing） | 4 / male / wu | `brawl` | 控制 / 减少手牌 | 荡尘、翦羽 | auto-draft |

## 技能组与差异

### 荡尘（dingfeng_xing_dangchen）

- 星丁奉（dingfeng_xing） · `dingfeng_xing_dangchen`（主动技（active）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以令一名其他角色交给你任意牌，然后你可以弃置等量张牌，令你本阶段内使用【杀】或普通锦囊牌指定该角色为目标后，可以进行一次判定，若判定结果的点数为X的倍数（X为你弃置的牌数），此牌对其额外结算一次。
  - 引用：实现 8 处（`src/engine/game-actions/zhugeliang-sp-skills.ts`×7、`src/engine/activation-preselect.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-21.ts`×2、`checks/engine/_checks-zhugeliang-sp.ts`×1）；登记：否
- 文本一致性：一致

### 翦羽（dingfeng_xing_jianyu）

- 星丁奉（dingfeng_xing） · `dingfeng_xing_jianyu`（锁定技（locked）；弃牌阶段（on_discard））
  - 权威描述：锁定技，当其他角色于你的回合内失去装备区里的牌后，你摸一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/base.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（星丁奉）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 荡尘**（星丁奉）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 荡尘**（星丁奉）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 荡尘**（星丁奉）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 荡尘**（星丁奉）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **机制 · 翦羽**（星丁奉）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 星丁奉（dingfeng_xing）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：荡尘（`dingfeng_xing_dangchen`）、翦羽（`dingfeng_xing_jianyu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dingfeng_xing
```
