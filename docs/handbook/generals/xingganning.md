---
schema: 3
id: xingganning
name: 星甘宁
status: auto-draft
sourceHash: da15c7b00e91b03937c48f854bdff9f2cc3ac8a7fbc5cb645fb85c365327f9fb
---

# 星甘宁（xingganning）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：星甘宁（xingganning）
- 定位：牌差 / 少弃牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`da15c7b00e91`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xingganning.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 星甘宁（xingganning） | 4 / male / wu | `brawl` | 牌差 / 少弃牌 | 锦帆、射却 | auto-draft |

## 技能组与差异

### 锦帆（xingganning_jinfan）

- 星甘宁（xingganning） · `xingganning_jinfan`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：①弃牌阶段开始时，你可以将若干张手牌置于你的武将牌上，称为“铃”（每种花色的“铃”至多各一张）。②你可以将“铃”当做你的手牌使用或打出。③当你的“铃”离开武将牌上时，你从牌堆中获得一张同花色的牌。
  - 引用：实现 6 处（`src/engine/turn-discard-phase.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-49.ts`×2、`checks/engine/_checks-xingganning.ts`×2）；登记：否
- 文本一致性：一致

### 射却（xingganning_sheque）

- 星甘宁（xingganning） · `xingganning_sheque`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：其他角色的准备阶段，若其装备区里有牌，你可以对其使用一张【杀】（此【杀】无视防具）。
  - 引用：实现 6 处（`src/engine/game-actions/xingganning-skills.ts`×5、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-xingganning.ts`×5、`checks/engine/_checks-spec-optional-13.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（星甘宁）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 锦帆**（星甘宁）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **留牌 · 锦帆**（星甘宁）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 射却**（星甘宁）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **边界 · 射却**（星甘宁）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。

## 形态详情

### 星甘宁（xingganning）

- 定位：牌差 / 少弃牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：锦帆（`xingganning_jinfan`）、射却（`xingganning_sheque`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xingganning
```
