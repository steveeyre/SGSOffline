---
schema: 3
id: taoqian
name: 陶谦
status: auto-draft
sourceHash: 5f1fafab08b43d8fb86ff96d5152cee1e49a744868ffef7bcc466d568797b853
---

# 陶谦（taoqian）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：陶谦（taoqian）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：6
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`5f1fafab08b4`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 揖让**：「揖让」的给牌/分配目标：给谁、给什么、自己至少留几张？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 陶谦（taoqian） | 3 / male / qun | `brawl` | 防御 / 肉盾 | 招祸、义襄、揖让 | auto-draft |

## 技能组与差异

### 招祸（taoqian_zhaohe）

- 陶谦（taoqian） · `taoqian_zhaohe`（锁定技（locked）；濒死时（on_dying））
  - 权威描述：锁定技，当其他角色进入濒死状态时，若你的体力上限大于1，你将体力上限减至1点，摸减少的上限数张牌。
  - 引用：实现 1 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

### 义襄（taoqian_yixiang）

- 陶谦（taoqian） · `taoqian_yixiang`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，其他角色的出牌阶段内：1.其使用的第一张牌对你造成伤害时，此伤害-1；2.其使用第二张牌时，若此牌为黑色，对你无效。
  - 引用：实现 3 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×2、`src/engine/game-actions/base.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

### 揖让（taoqian_yirang）

- 陶谦（taoqian） · `taoqian_yirang`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以将所有非基本牌交给一名其他角色，然后若其体力上限大于你，将体力上限增至与该角色相同并回复X点体力（X为你给出的牌数）。
  - 引用：实现 1 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-state.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（陶谦）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **机制 · 招祸**（陶谦）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **机制 · 义襄**（陶谦）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 义襄**（陶谦）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **边界 · 义襄**（陶谦）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 揖让**（陶谦）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **回复 · 揖让**（陶谦）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 陶谦（taoqian）

- 定位：防御 / 肉盾
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：招祸（`taoqian_zhaohe`）、义襄（`taoqian_yixiang`）、揖让（`taoqian_yirang`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=taoqian
```
