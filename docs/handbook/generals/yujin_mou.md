---
schema: 3
id: yujin_mou
name: 谋于禁
status: auto-draft
sourceHash: 74e3e44a46e4e702f2e1a0cab454a2e0909152fbaf135bd11ac5988a04299f39
---

# 谋于禁（yujin_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋于禁（yujin_mou）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`74e3e44a46e4`
- 同族其他技能组（技能组不同，不合并）：[SP于禁（yujin_sp）](../generals/yujin_sp.md)、[界于禁（yujin_jie）](../generals/yujin_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 狭援**：「狭援」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 狭援**：「狭援」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **给牌目标 · 节钺**：「节钺」的给牌/分配目标：给谁、给什么、自己至少留几张？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋于禁（yujin_mou） | 4 / male / wei | `brawl` | 防御 / 团队保护 | 狭援、节钺 | auto-draft |

## 技能组与差异

### 狭援（yujin_mou_xiayuan）

- 谋于禁（yujin_mou） · `yujin_mou_xiayuan`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：每轮限一次，当其他角色受到伤害后，若此次伤害令其失去了全部的“护甲”，你可以弃置两张手牌，令其重新获得失去的“护甲”。
  - 引用：实现 6 处（`src/engine/game-actions/yujin-mou-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/options.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-spec-optional-15.ts`×2）；登记：否
- 文本一致性：一致

### 节钺（yujin_mou_jieyue）

- 谋于禁（yujin_mou） · `yujin_mou_jieyue`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以令一名其他角色获得1点“护甲”，然后其可以交给你一张牌。
  - 引用：实现 11 处（`src/engine/turn-finish.ts`×4、`src/engine/game-actions/options.ts`×2、`src/engine/activation-preselect.ts`×1 等 7 个文件）；AI 3 处（`src/engine/ai-respond-targets.ts`×2、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-core.ts`×3、`checks/engine/_checks-spec-optional-13.ts`×2、`checks/engine/_skill-confirm-policy.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋于禁）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 狭援**（谋于禁）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 狭援**（谋于禁）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 狭援**（谋于禁）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 节钺**（谋于禁）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋于禁（yujin_mou）

- 定位：防御 / 团队保护
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：谋（未找到同名基武将，按独立卡处理）
- 技能：狭援（`yujin_mou_xiayuan`）、节钺（`yujin_mou_jieyue`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yujin_mou
```
