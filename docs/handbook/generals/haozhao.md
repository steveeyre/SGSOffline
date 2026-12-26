---
schema: 3
id: haozhao
name: 界郝昭
status: auto-draft
sourceHash: 63444c589c12a234ae36863924ccd7d53d537df2805f5b1577d25fab9af4a71b
---

# 界郝昭（haozhao）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界郝昭（haozhao）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：7（变体（界））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`63444c589c12`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 镇骨**：「镇骨」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 镇骨**：「镇骨」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **卖血安全线 · 整备**：「整备」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 整备**：「整备」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界郝昭（haozhao） | 4 / male / wei | `brawl` | 控制 / 减少手牌 | 镇骨、整备 | auto-draft |

## 技能组与差异

### 镇骨（haozhao_zhengu）

- 界郝昭（haozhao） · `haozhao_zhengu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以选择一名其他角色，你的回合结束时和该角色的下个回合结束时，其将手牌摸至（至多摸至五张）或弃置至与你手牌数相同。
  - 引用：实现 8 处（`src/engine/game-actions/respond-target-pick.ts`×3、`src/engine/turn-end-phase.ts`×3、`src/engine/game-actions/options.ts`×1 等 4 个文件）；AI 3 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-45.ts`×2、`checks/engine/_checks-lvbu-shen.ts`×1）；登记：否
- 文本一致性：一致

### 整备（haozhao_zhengbei）

- 界郝昭（haozhao） · `haozhao_zhengbei`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段开始时，你可以选择一项：①失去1点体力，然后摸两张牌；②弃置两张牌，若你已受伤，则回复1点体力。
  - 引用：实现 2 处（`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/lvbu-shen-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-lvbu-shen.ts`×3）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界郝昭）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 镇骨**（界郝昭）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 镇骨**（界郝昭）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 整备**（界郝昭）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 整备**（界郝昭）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 整备**（界郝昭）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **回复 · 整备**（界郝昭）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界郝昭（haozhao）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：补牌
- 技能：镇骨（`haozhao_zhengu`）、整备（`haozhao_zhengbei`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=haozhao
```
