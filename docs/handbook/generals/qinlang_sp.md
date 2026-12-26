---
schema: 3
id: qinlang_sp
name: SP秦朗
status: auto-draft
sourceHash: 647d2bdf805fe77d9efba46daa6c64c97fa7dba966500cb8ee3b6204f6e25cb5
---

# SP秦朗（qinlang_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP秦朗（qinlang_sp）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：11（变体（SP））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`647d2bdf805f`
- 同族其他技能组（技能组不同，不合并）：[秦朗（qinlang）](../generals/qinlang.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 昊宠**：「昊宠」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 昊宠**：「昊宠」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **卖血安全线 · 矜谨**：「矜谨」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 矜谨**：「矜谨」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP秦朗（qinlang_sp） | 4 / male / wei | `brawl` | 牌差 / 多摸牌 | 昊宠、矜谨 | auto-draft |

## 技能组与差异

### 昊宠（qinlang_sp_haochong）

- SP秦朗（qinlang_sp） · `qinlang_sp_haochong`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用一张牌后，你可以将手牌摸至/弃置至手牌上限（至多摸五张）并令手牌上限-1/+1。
  - 引用：实现 3 处（`src/engine/game-actions/wangyun-zu-skills.ts`×3）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-zero-assert.ts`×1）；登记：否
- 文本一致性：一致

### 矜谨（qinlang_sp_jinjin）

- SP秦朗（qinlang_sp） · `qinlang_sp_jinjin`（被动技（passive）；on_damage_dealt）
  - 权威描述：每回合限两次，当你造成或受到伤害后，你可以将手牌上限调整至体力值，令伤害来源弃置任意张牌（至多为X张，X为你调整的手牌上限数的差值且至少为1），然后你摸Y张牌（Y为X减其弃置的牌数）。
  - 引用：实现 5 处（`src/engine/game-actions/qinlang-sp-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-core.ts`×3、`checks/engine/_checks-skill-asks.ts`×1、`checks/engine/_checks-skills-15.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP秦朗）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 昊宠**（SP秦朗）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 昊宠**（SP秦朗）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 昊宠**（SP秦朗）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **时机 · 矜谨**（SP秦朗）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 矜谨**（SP秦朗）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 矜谨**（SP秦朗）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 矜谨**（SP秦朗）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP秦朗（qinlang_sp）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：SP（基武将：秦朗（qinlang））
- 技能：昊宠（`qinlang_sp_haochong`）、矜谨（`qinlang_sp_jinjin`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=qinlang_sp
```
