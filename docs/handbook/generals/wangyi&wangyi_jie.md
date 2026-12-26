---
schema: 3
id: wangyi
name: 王异 / 界王异
status: auto-draft
sourceHash: 51cb615217f0029bed79539a3091fe1683a4f7720b7600badd936c97ccae204e
---

# 王异 / 界王异（wangyi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：王异（wangyi）、界王异（wangyi_jie）
- 定位：防御 / 肉盾
- 合并形态数：2
- 审校优先级：7（变体（界））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`51cb615217f0`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「贞烈、秘计」上的文本/数值不同（涉及 界王异、王异）：哪些操作可共用、哪些必须按形态分开？
- [ ] **卖血安全线 · 贞烈**：「贞烈」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 贞烈**：「贞烈」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **给牌目标 · 秘计**：「秘计」的给牌/分配目标：给谁、给什么、自己至少留几张？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 王异（wangyi） | 3 / female / wei | `balance`、`balance_ext` | 防御 / 肉盾 | 贞烈、秘计 | auto-draft |
| 界王异（wangyi_jie） | 3 / female / wei | `brawl` | 防御 / 肉盾 | 贞烈、秘计 | auto-draft |

## 技能组与差异

### 贞烈（wangyi_zhenlie）

- 界王异（wangyi_jie） · `wangyi_jie_zhenlie`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为其他角色使用【杀】或普通锦囊牌的目标后，你可以失去1点体力，令此牌对你无效，然后你选择一项：1.获得其一张牌；2.于本回合的结束阶段发动一次“秘计”。
  - 引用：实现 29 处（`src/engine/game-actions/respond-confirm.ts`×7、`src/engine/game-actions/card-play-tricks.ts`×5、`src/engine/game-actions/card-play.ts`×5 等 9 个文件）；AI 4 处（`src/engine/local-ai-play-candidates.ts`×2、`src/engine/local-ai.ts`×2）；检查 3 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-zhenlie-aocai.ts`×1）；登记：否
- 王异（wangyi） · `wangyi_zhenlie`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为其他角色使用【杀】或普通锦囊牌的目标后，你可以失去1点体力，令此牌对你无效，然后你弃置其一张牌。
  - 引用：实现 13 处（`src/engine/game-actions/respond-confirm.ts`×3、`src/engine/game-actions/card-play-tricks.ts`×2、`src/engine/game-actions/card-play.ts`×2 等 8 个文件）；AI 2 处（`src/engine/local-ai-play-candidates.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zhenlie-aocai.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 秘计（wangyi_miji）

- 界王异（wangyi_jie） · `wangyi_jie_miji`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以摸X张牌（X为你已损失的体力值），然后可以将至多等量的牌交给其他角色。
  - 引用：实现 9 处（`src/engine/turn-end-phase.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 6 个文件）；AI 3 处（`src/engine/ai-damage.ts`×2、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-spec-optional-2.ts`×1）；登记：否
- 王异（wangyi） · `wangyi_miji`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以摸X张牌（X为你已损失的体力值），然后可以将等量的手牌交给其他角色。
  - 引用：实现 9 处（`src/engine/turn-end-phase.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-spec-optional-2.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（王异、界王异）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 贞烈**（王异、界王异）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 贞烈**（王异）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 贞烈**（王异、界王异）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **边界 · 贞烈**（王异、界王异）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 秘计**（王异、界王异）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 王异（wangyi）

- 定位：防御 / 肉盾
- 体力/性别/势力：3 / female / wei
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：贞烈（`wangyi_zhenlie`）、秘计（`wangyi_miji`）

### 界王异（wangyi_jie）

- 定位：防御 / 肉盾
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：界（基武将：王异（wangyi））
- 技能：贞烈（`wangyi_jie_zhenlie`）、秘计（`wangyi_jie_miji`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangyi
```
