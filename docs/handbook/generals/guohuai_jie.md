---
schema: 3
id: guohuai_jie
name: 界郭淮
status: auto-draft
sourceHash: 71a7f44f50cdcf5be3772a612cfa0a162b7ee7f0d1c50eb4c6347a255408b96b
---

# 界郭淮（guohuai_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界郭淮（guohuai_jie）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：7（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 本文件源哈希：`71a7f44f50cd`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/guohuai_jie.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界郭淮（guohuai_jie） | 4 / male / wei | `brawl` | 牌差 / 多摸牌 | 精策 | auto-draft |

## 技能组与差异

### 精策（guohuai_jingce）

- 界郭淮（guohuai_jie） · `guohuai_jingce`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：①一名角色的出牌阶段结束时，你可以摸你本回合使用过的牌的类别数张牌；②当你于回合内使用每种花色的第一张牌结算结束后，你的手牌上限+1。
  - 引用：实现 9 处（`src/engine/turn-manager.ts`×4、`src/engine/game-actions/card-play.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-9.ts`×2、`checks/engine/_checks-zero-assert.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界郭淮）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 精策**（界郭淮）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **留牌 · 精策**（界郭淮）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **留牌 · 精策**（界郭淮）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 界郭淮（guohuai_jie）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：精策（`guohuai_jingce`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guohuai_jie
```
