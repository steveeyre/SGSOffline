---
schema: 3
id: xizhicai
name: 戏志才
status: auto-draft
sourceHash: 17a55fba2097ce8f941ab74c791e0afbc3f2c7503a5f5596283a1f91929df423
---

# 戏志才（xizhicai）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：戏志才（xizhicai）
- 定位：辅助 / 受伤补牌
- 合并形态数：1
- 审校优先级：10
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`17a55fba2097`
- 同族其他技能组（技能组不同，不合并）：[谋戏志才（xizhicai_mou）](../generals/xizhicai_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 先辅**：「先辅」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **卖血安全线 · 筹策**：「筹策」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 筹策**：「筹策」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 戏志才（xizhicai） | 3 / male / wei | `brawl` | 辅助 / 受伤补牌 | 天妒、先辅、筹策 | auto-draft |

## 技能组与差异

### 天妒（xizhicai_tiandu）

- 戏志才（xizhicai） · `xizhicai_tiandu`（被动技（passive）；判定时（on_judge））
  - 权威描述：当你的判定牌生效后，你可以获得之。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-asks.ts`×1、`src/engine/turn-judge-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_skill-confirm-policy.ts`×1）；登记：否
- 文本一致性：一致

### 先辅（xizhicai_xianfu）

- 戏志才（xizhicai） · `xizhicai_xianfu`（锁定技（locked）；on_game_start）
  - 权威描述：锁定技，游戏开始时，你选择一名其他角色。当该角色受到伤害后，你受到等量的伤害；当该角色回复体力后，你回复等量的体力。
  - 引用：实现 8 处（`src/engine/game-actions/responses/support.ts`×3、`src/engine/game-actions/setup.ts`×2、`src/engine/game-actions/skill-hooks.ts`×2 等 4 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-engine-rules.ts`×2）；登记：否
- 文本一致性：一致

### 筹策（xizhicai_chouce）

- 戏志才（xizhicai） · `xizhicai_chouce`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到1点伤害后，你可以进行一次判定，若结果为黑色，你弃置一名角色区域里的一张牌；若结果为红色，你令一名角色摸一张牌（若其为“先辅”角色，其改为摸两张牌）。
  - 引用：实现 8 处（`src/engine/general-meta.ts`×4、`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zero-assert.ts`×1、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（戏志才）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 天妒**（戏志才）：判定前检查改判牌/花色；只为关键判定（乐/兵粮/闪电/八卦等）交牌。
- **结算 · 天妒**（戏志才）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **机制 · 先辅**（戏志才）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **回复 · 先辅**（戏志才）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 筹策**（戏志才）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 筹策**（戏志才）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 筹策**（戏志才）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 筹策**（戏志才）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 戏志才（xizhicai）

- 定位：辅助 / 受伤补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 副标签：防御/团队保护
- 技能：天妒（`xizhicai_tiandu`）、先辅（`xizhicai_xianfu`）、筹策（`xizhicai_chouce`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xizhicai
```
