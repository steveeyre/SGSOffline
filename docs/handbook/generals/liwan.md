---
schema: 3
id: liwan
name: 李婉
status: auto-draft
sourceHash: 1dba9d9534b38874512331c30b53567f72c5f4e7dcc4f4c97917e50d2e8f4a3f
---

# 李婉（liwan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：李婉（liwan）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`1dba9d9534b3`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 联对**：「联对」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **给牌目标 · 别君**：「别君」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **卖血安全线 · 别君**：「别君」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 李婉（liwan） | 3 / female / wei | `brawl` | 辅助 / 条件补牌 | 联对、别君 | auto-draft |

## 技能组与差异

### 联对（liwan_liandui）

- 李婉（liwan） · `liwan_liandui`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你使用一张牌时，若上一张牌的使用者不为你，你可以令其摸两张牌；其他角色使用一张牌时，若上一张牌的使用者为你，其可以令你摸两张牌。
  - 引用：实现 6 处（`src/engine/game-actions/sunquan-zhi-skills.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_skill-confirm-policy.ts`×2）；登记：否
- 文本一致性：一致

### 别君（liwan_biejun）

- 李婉（liwan） · `liwan_biejun`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：①其他角色的出牌阶段限一次，其可以交给你一张手牌；②每回合限一次，当你受到伤害时，若你的手牌中没有本回合以此法获得的牌，你可以翻面，防止此伤害。
  - 引用：实现 6 处（`src/engine/game-actions/sunquan-zhi-skills.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-spec-optional-28.ts`×2、`checks/engine/_checks-core.ts`×1、`checks/engine/_checks-skills-20.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（李婉）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 联对**（李婉）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 别君**（李婉）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 别君**（李婉）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 别君**（李婉）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **边界 · 别君**（李婉）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 李婉（liwan）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：无
- 技能：联对（`liwan_liandui`）、别君（`liwan_biejun`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liwan
```
