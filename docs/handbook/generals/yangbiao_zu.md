---
schema: 3
id: yangbiao_zu
name: 族杨彪
status: auto-draft
sourceHash: b86c98a80d916c8ef9c8e185d924b3626c8c72918f1ee7c41d15bab5a9ec0dd6
---

# 族杨彪（yangbiao_zu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：族杨彪（yangbiao_zu）
- 定位：辅助 / 主动补牌
- 合并形态数：1
- 审校优先级：15（变体（族）；长文本技能：间难）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`b86c98a80d91`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 间难**：「间难」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **判定与控顶 · 间难**：「间难」的判定/控顶策略：什么时候改判或控顶，哪些判定值得交牌？
- [ ] **代价取舍 · 去惑**：「去惑」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族杨彪（yangbiao_zu） | 3 / male / qun | `brawl` | 辅助 / 主动补牌 | 间难、义叱、去惑 | auto-draft |

## 技能组与差异

### 间难（yangbiao_zu_jiannan）

- 族杨彪（yangbiao_zu） · `yangbiao_zu_jiannan`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以摸两张牌。若如此做，此阶段一名角色失去所有“间难”牌或最后的手牌后，若没有角色处于濒死状态，你令一名角色执行一项：1.弃置两张牌；2.摸两张牌；3.重铸所有装备牌；4.将一张锦囊牌置于牌堆顶或失去 1 点体力。每回合每个选项限一次。
  - 引用：实现 1 处（`src/engine/game-actions/wang-yang-zu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 义叱（yangbiao_zu_yichi）

- 族杨彪（yangbiao_zu） · `yangbiao_zu_yichi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以拼点，若你赢，没赢的角色依次执行“间难”前 X 个选项（X 为你本回合发动“间难”的次数）。
  - 引用：实现 2 处（`src/engine/game-actions/pindian.ts`×1、`src/engine/game-actions/wang-yang-zu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-brawl-phase.ts`×1）；登记：否
- 文本一致性：一致

### 去惑（yangbiao_zu_quhuo）

- 族杨彪（yangbiao_zu） · `yangbiao_zu_quhuo`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：宗族技，当你每回合第一次不因使用、打出或弃置而失去手牌中的【酒】或装备牌后，你可以令一名同族角色回复 1 点体力。
  - 引用：实现 1 处（`src/engine/game-actions/responses/support.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-brawl-phase.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族杨彪）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 间难**（族杨彪）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 间难**（族杨彪）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 间难**（族杨彪）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 义叱**（族杨彪）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 去惑**（族杨彪）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 去惑**（族杨彪）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 去惑**（族杨彪）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **回复 · 去惑**（族杨彪）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 族杨彪（yangbiao_zu）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 技能：间难（`yangbiao_zu_jiannan`）、义叱（`yangbiao_zu_yichi`）、去惑（`yangbiao_zu_quhuo`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yangbiao_zu
```
