---
schema: 3
id: madai
name: 界马岱
status: auto-draft
sourceHash: c49d8cf5591e92720954535c697432122231f6b8c4b86cefa121cdb72520e6a4
---

# 界马岱（madai）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界马岱（madai）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：7（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`c49d8cf5591e`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/madai.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界马岱（madai） | 4 / male / shu | `balance_ext`、`brawl` | 菜刀 / 强中 | 马术、潜袭 | auto-draft |

## 技能组与差异

### 马术（madai_mashu）

- 界马岱（madai） · `madai_mashu`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你计算与其他角色的距离-1。
  - 引用：实现 1 处（`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-5.ts`×1）；登记：否
- 文本一致性：一致

### 潜袭（madai_qianxi）

- 界马岱（madai） · `madai_qianxi`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以展示一张牌，令距离为1的其他角色本回合不能使用或打出与展示牌颜色相同的手牌。若如此做，你本回合使用此牌造成的伤害+1。
  - 引用：实现 6 处（`src/engine/turn-start-phase.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1 等 5 个文件）；AI 3 处（`src/engine/local-ai.ts`×2、`src/engine/ai-keep-context.ts`×1）；检查 2 处（`checks/engine/_checks-spec-optional-49.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界马岱）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 马术**（界马岱）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 马术**（界马岱）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **复用 · 马术**（界马岱）：与 星马岱 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 潜袭**（界马岱）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **目标 · 潜袭**（界马岱）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 界马岱（madai）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / shu
- 将池：`balance_ext`、`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：马术（`madai_mashu`）、潜袭（`madai_qianxi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=madai
```
