---
schema: 3
id: zhujun_shan
name: 闪朱儁
status: auto-draft
sourceHash: 67d852f8c6761d1161126267ccbf739929566755705ab79694144c24adc4c786
---

# 闪朱儁（zhujun_shan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：闪朱儁（zhujun_shan）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：9（变体（闪））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`67d852f8c676`
- 同族其他技能组（技能组不同，不合并）：[朱儁（zhujun）](../generals/zhujun.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 拒降**：「拒降」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **代价取舍 · 拒降**：「拒降」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 闪朱儁（zhujun_shan） | 4 / male / qun | `brawl` | 菜刀 / 强中 | 分敌、拒降 | auto-draft |

## 技能组与差异

### 分敌（zhujun_shan_fendi）

- 闪朱儁（zhujun_shan） · `zhujun_shan_fendi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】指定唯一目标后，你可以展示该角色的至多X张手牌（X为你的体力上限）。若如此做，直到此【杀】结算结束，其只能使用或打出这些牌，当此【杀】对其造成伤害后，你获得其手牌或弃牌堆中的这些牌。
  - 引用：实现 5 处（`src/engine/game-actions/wangyun-zu-skills.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/zhujun-shan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-core.ts`×1、`checks/engine/_checks-skills-4b.ts`×1）；登记：否
- 文本一致性：一致

### 拒降（zhujun_shan_jujiang）

- 闪朱儁（zhujun_shan） · `zhujun_shan_jujiang`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：每回合限一次，当你于摸牌阶段外获得牌后，你可以弃置之，你每以此法弃置一张牌，当前回合角色本回合使用【杀】的次数便+1。
  - 引用：实现 5 处（`src/engine/game-actions/wangyun-zu-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-skills-25.ts`×8、`checks/engine/_checks-skills-4b.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪朱儁）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 分敌**（闪朱儁）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 拒降**（闪朱儁）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **次数 · 拒降**（闪朱儁）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 拒降**（闪朱儁）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 闪朱儁（zhujun_shan）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：闪（基武将：朱儁（zhujun））
- 技能：分敌（`zhujun_shan_fendi`）、拒降（`zhujun_shan_jujiang`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhujun_shan
```
