---
schema: 3
id: caopi_jie
name: 界曹丕
status: auto-draft
sourceHash: 16ae12d3bc8c6c3b47dfdd41d2945125a699a5784ebecb1d6c33fde3ccb8fd36
---

# 界曹丕（caopi_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界曹丕（caopi_jie）
- 定位：控制 / 限制出牌
- 合并形态数：1
- 审校优先级：15（变体（界）；主公技模式差异）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`16ae12d3bc8c`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 放逐**：「放逐」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 放逐**：「放逐」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 举才**：「举才」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界曹丕（caopi_jie） | 3 / male / wei | `brawl` | 控制 / 限制出牌 | 行殇、放逐、举才 | auto-draft |

## 技能组与差异

### 行殇（caopi_xingshang）

- 界曹丕（caopi_jie） · `caopi_jie_xingshang`（被动技（passive）；on_killed）
  - 权威描述：当其他角色死亡时，你可以选择一项：1.获得其所有牌；2.回复1点体力。
  - 引用：实现 4 处（`src/engine/game-actions/caomao-sp-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-37.ts`×2、`checks/engine/_checks-caomao-sp.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 放逐（caopi_fangzhu）

- 界曹丕（caopi_jie） · `caopi_jie_fangzhu`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，你可以令一名其他角色选择一项：1.摸X张牌并翻面；2.弃置X张牌并失去1点体力。（X为你已损失的体力值）
  - 引用：实现 11 处（`src/engine/game-actions/caomao-sp-skills.ts`×9、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-caomao-sp.ts`×4、`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_checks-spec-optional-6.ts`×2 等 5 个文件）；登记：否
- 文本一致性：一致

### 举才（caopi_jucai）

- 界曹丕（caopi_jie） · `caopi_jie_jucai`（被动技（passive）；摸牌阶段（on_draw_cards）；主公技）
  - 权威描述：主公技，其他魏势力角色跳过阶段或回合时，可以令你摸一张牌。
  - 引用：实现 5 处（`src/engine/game-actions/lord-skills.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-state.ts`×2、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界曹丕）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 行殇**（界曹丕）：触发时机 on_killed：确认触发条件与是否值得发动，别错过响应窗口。
- **回复 · 行殇**（界曹丕）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 放逐**（界曹丕）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 放逐**（界曹丕）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 放逐**（界曹丕）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **代价 · 放逐**（界曹丕）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **时机 · 举才**（界曹丕）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **模式 · 举才**（界曹丕）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界曹丕（caopi_jie）

- 定位：控制 / 限制出牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：行殇（`caopi_jie_xingshang`）、放逐（`caopi_jie_fangzhu`）、举才（`caopi_jie_jucai`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caopi_jie
```
