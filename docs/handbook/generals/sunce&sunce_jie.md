---
schema: 3
id: sunce
name: 孙策 / 界孙策
status: auto-draft
sourceHash: 72a21472fa339535fd49394e5775fe5a2fbb11dfbc967f40cfe0beaccefb2b60
---

# 孙策 / 界孙策（sunce）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：孙策（sunce）、界孙策（sunce_jie）
- 定位：防御 / 肉盾
- 合并形态数：2
- 审校优先级：17（主公技模式差异；变体（界））
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`72a21472fa33`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「激昂、魂姿」上的文本/数值不同（涉及 孙策、界孙策）：哪些操作可共用、哪些必须按形态分开？
- [ ] **卖血安全线 · 激昂**：「激昂」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **使用时机 · 激昂**：「激昂」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **补牌分配 · 魂姿**：「魂姿」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **给牌目标 · 立军**：「立军」的给牌/分配目标：给谁、给什么、自己至少留几张？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孙策（sunce） | 4 / male / wu | `classic2013` | 防御 / 肉盾 | 激昂、魂姿、立军 | auto-draft |
| 界孙策（sunce_jie） | 4 / male / wu | `balance`、`balance_ext`、`brawl` | 防御 / 肉盾 | 激昂、魂姿、立军 | auto-draft |

## 技能组与差异

### 激昂（sunce_jiang）

- 孙策（sunce） · `sunce_jiang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【决斗】或红色【杀】指定目标后，或成为【决斗】或红色【杀】的目标后，你可摸一张牌。
  - 引用：实现 8 处（`src/engine/game-actions/skill-core.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/respond-skill-activate.ts`×1 等 5 个文件）；AI 4 处（`src/engine/ai-damage.ts`×1、`src/engine/ai-keep.ts`×1、`src/engine/ai-synergy.ts`×1 等 4 个文件）；检查 2 处（`checks/engine/_checks-skills-1b.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界孙策（sunce_jie） · `sunce_jie_jiang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：①当你使用【决斗】或红色【杀】指定目标后，或成为【决斗】或红色【杀】的目标后，你可以摸一张牌；②当每回合首次有【决斗】和红色【杀】因弃置进入弃牌堆后，你可以失去1点体力并获得之。
  - 引用：实现 17 处（`src/engine/game-actions/skill-core.ts`×6、`src/engine/ai-respond/skill-activate-confirm.ts`×4、`src/engine/game-actions/respond-skill-activate.ts`×2 等 6 个文件）；AI 8 处（`src/engine/ai-damage.ts`×2、`src/engine/ai-keep.ts`×2、`src/engine/ai-synergy.ts`×2 等 4 个文件）；检查 5 处（`checks/engine/_checks-skills-1.ts`×2、`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-skills-1b.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 魂姿（sunce_hunzi）

- 孙策（sunce） · `sunce_hunzi`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若你的体力值为1，你减1点体力上限，然后获得技能"英姿"和"英魂"。
  - 引用：实现 2 处（`src/engine/general-playbook.ts`×1、`src/engine/turn-start-phase.ts`×1）；AI 3 处（`src/engine/ai-damage.ts`×1、`src/engine/ai-taunt.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-taunt-profile.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界孙策（sunce_jie） · `sunce_jie_hunzi`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，若你的体力值为1，你加1点体力上限，获得“英姿”和“英魂”，然后你选择一项：1.摸两张牌；2.回复1点体力。
  - 引用：实现 7 处（`src/engine/turn-start-phase.ts`×3、`src/engine/general-playbook.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 6 处（`src/engine/ai-damage.ts`×2、`src/engine/ai-taunt.ts`×2、`src/engine/local-ai.ts`×2）；检查 12 处（`checks/engine/_checks-skills-1.ts`×7、`checks/engine/_skill-confirm-policy.ts`×2、`checks/engine/_variant-text-data.ts`×2 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 立军（sunce_lijun）

- 界孙策（sunce_jie） · `sunce_jie_lijun`（被动技（passive）；使用牌时（on_use_card）；主公技）
  - 权威描述：主公技，其他吴势力角色的出牌阶段限一次，当其使用【杀】结算结束后，其可以将此【杀】交给你并摸一张牌
  - 引用：实现 6 处（`src/engine/game-actions/lord-more-skills.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 6 处（`checks/engine/_checks-brawl-state.ts`×4、`checks/engine/_skill-confirm-policy.ts`×2）；登记：否
- 孙策（sunce） · `sunce_lijun`（被动技（passive）；使用牌时（on_use_card）；主公技）
  - 权威描述：主公技，其他吴势力角色的出牌阶段限一次，当其使用【杀】结算结束后，其可以将此【杀】交给你并摸一张牌
  - 引用：实现 5 处（`src/engine/game-actions/lord-more-skills.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-state.ts`×3、`checks/engine/_skill-confirm-policy.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孙策、界孙策）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 激昂**（孙策、界孙策）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 激昂**（孙策、界孙策）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 魂姿**（孙策、界孙策）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 立军**（孙策、界孙策）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 立军**（孙策、界孙策）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **模式 · 立军**（孙策、界孙策）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。
- **次数 · 激昂**（界孙策）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 激昂**（界孙策）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 激昂**（界孙策）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **回复 · 魂姿**（界孙策）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 孙策（sunce）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wu
- 将池：`classic2013`
- 变体关系：无
- 技能：激昂（`sunce_jiang`）、魂姿（`sunce_hunzi`）、立军（`sunce_lijun`）

### 界孙策（sunce_jie）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wu
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：界（基武将：孙策（sunce））
- 技能：激昂（`sunce_jie_jiang`）、魂姿（`sunce_jie_hunzi`）、立军（`sunce_jie_lijun`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunce
```
