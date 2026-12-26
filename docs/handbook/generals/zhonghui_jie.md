---
schema: 3
id: zhonghui_jie
name: 界钟会
status: auto-draft
sourceHash: 2f72562a16c20e36804b5f90ef9575eb4a6044e5a6d0adc6e92890d0abb3901e
---

# 界钟会（zhonghui_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界钟会（zhonghui_jie）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：9（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`2f72562a16c2`
- 同族其他技能组（技能组不同，不合并）：[族钟会（zhonghui_zu）](../generals/zhonghui_zu.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 权计**：「权计」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 权计**：「权计」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **补牌分配 · 自立**：「自立」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界钟会（zhonghui_jie） | 4 / male / wei | `brawl` | 防御 / 肉盾 | 权计、自立 | auto-draft |

## 技能组与差异

### 权计（zhonghui_quanji）

- 界钟会（zhonghui_jie） · `zhonghui_quanji`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你造成或受到1点伤害后，你可以摸一张牌并令当前回合角色将一张手牌置于你的武将牌上，称为“权”（你的手牌上限增加“权”的数量）。
  - 引用：实现 10 处（`src/engine/game-actions/zhonghui-skills.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 9 个文件）；AI 4 处（`src/engine/ai-damage.ts`×2、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-spec-optional-17.ts`×2）；登记：否
- 文本一致性：一致

### 自立（zhonghui_zili）

- 界钟会（zhonghui_jie） · `zhonghui_zili`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，一名角色的准备阶段，若“权”的数量不小于3，你选择一项：1.回复1点体力；2.摸两张牌。若如此做，你减1点体力上限，获得技能“排异”。
  - 引用：实现 6 处（`src/engine/turn-start-phase.ts`×2、`src/engine/game-actions/options.ts`×1、`src/engine/game-actions/respond-common.ts`×1 等 5 个文件）；AI 4 处（`src/engine/ai-damage.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/ai-taunt.ts`×1 等 4 个文件）；检查 1 处（`checks/engine/_checks-zero-assert.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界钟会）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 权计**（界钟会）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **留牌 · 权计**（界钟会）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **时机 · 自立**（界钟会）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **回复 · 自立**（界钟会）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 界钟会（zhonghui_jie）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：权计（`zhonghui_quanji`）、自立（`zhonghui_zili`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhonghui_jie
```
