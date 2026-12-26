---
schema: 3
id: yangfeng_mou
name: 谋杨奉
status: auto-draft
sourceHash: 7c07800be0c6ea52c5d0076a30417ba443b067c63b4f1b55810ebcb85968b296
---

# 谋杨奉（yangfeng_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋杨奉（yangfeng_mou）
- 定位：控制 / 伤害节奏
- 合并形态数：1
- 审校优先级：17（变体（谋）；长文本技能：歧抉）
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`7c07800be0c6`
- 同族其他技能组（技能组不同，不合并）：[杨奉（yangfeng）](../generals/yangfeng.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 逐波**：「逐波」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **使用时机 · 逐波**：「逐波」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **转化优先级 · 挟势**：「挟势」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **卖血安全线 · 歧抉**：「歧抉」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **使用时机 · 歧抉**：「歧抉」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋杨奉（yangfeng_mou） | 3 / male / qun | `brawl` | 控制 / 伤害节奏 | 逐波、挟势、歧抉 | auto-draft |

## 技能组与差异

### 逐波（yangfeng_mou_zhuobo）

- 谋杨奉（yangfeng_mou） · `yangfeng_mou_zhuobo`（被动技（passive）；on_damage_dealt）
  - 权威描述：每回合限一次，一名角色于其出牌阶段外造成伤害时，你可以失去1点体力并选择一项：1.你与其各摸两张牌；2.此伤害+1。
  - 引用：实现 1 处（`src/engine/game-actions/yangfeng-mou-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-12.ts`×4、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

### 挟势（yangfeng_mou_xieshi）

- 谋杨奉（yangfeng_mou） · `yangfeng_mou_xieshi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：其他角色的结束阶段，若你手牌数与本回合开始时不同，你可以视为使用一张本回合进入弃牌堆的基本牌或普通锦囊牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/yangfeng-mou-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-12.ts`×2）；登记：否
- 文本一致性：一致

### 歧抉（yangfeng_mou_qijue）

- 谋杨奉（yangfeng_mou） · `yangfeng_mou_qijue`（限定技（limited）；濒死时（on_dying））
  - 权威描述：限定技，一名角色进入濒死状态时，你可以令其回复两点体力并摸两张牌，然后你将“逐波”中的“造成”改为“受到”；若该角色为你，你将“逐波”的触发条件修改为“你于回合外造成或受到伤害时”并且不再需要失去体力。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/yangfeng-mou-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-12.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋杨奉）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 逐波**（谋杨奉）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 逐波**（谋杨奉）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 逐波**（谋杨奉）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **时机 · 挟势**（谋杨奉）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **结算 · 挟势**（谋杨奉）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 歧抉**（谋杨奉）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 歧抉**（谋杨奉）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 歧抉**（谋杨奉）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **代价 · 歧抉**（谋杨奉）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **回复 · 歧抉**（谋杨奉）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋杨奉（yangfeng_mou）

- 定位：控制 / 伤害节奏
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：谋（基武将：杨奉（yangfeng））
- 技能：逐波（`yangfeng_mou_zhuobo`）、挟势（`yangfeng_mou_xieshi`）、歧抉（`yangfeng_mou_qijue`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yangfeng_mou
```
