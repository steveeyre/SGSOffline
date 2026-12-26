---
schema: 3
id: sunxiu_jie
name: 界孙休
status: auto-draft
sourceHash: 52acfd85bf7d91d66e0ab04f7534405139bdbfc9765ed7c009733c08b8d9d89e
---

# 界孙休（sunxiu_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界孙休（sunxiu_jie）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：19（变体（界）；长文本技能：宴诛；主公技模式差异）
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`52acfd85bf7d`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 宴诛**：「宴诛」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 宴诛**：「宴诛」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **判定与控顶 · 兴学**：「兴学」的判定/控顶策略：什么时候改判或控顶，哪些判定值得交牌？
- [ ] **补牌分配 · 兴学**：「兴学」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **转化优先级 · 诏缚**：「诏缚」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界孙休（sunxiu_jie） | 3 / male / wu | `brawl` | 控制 / 减少手牌 | 宴诛、兴学、诏缚 | auto-draft |

## 技能组与差异

### 宴诛（sunxiu_yanzhu）

- 界孙休（sunxiu_jie） · `sunxiu_yanzhu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令一名其他角色选择一项：1.弃置一张牌并获得“诛”直到其下个回合开始（当有“诛”的角色受到伤害时，移去“诛”，此伤害+1）；2.令你获得其装备区里的所有牌（至少一张），然后你将此技能修改为：出牌阶段限一次，你可以令一名其他角色获得“诛”直到其下个回合开始。
  - 引用：实现 10 处（`src/engine/game-actions/skill-use.ts`×6、`src/engine/game-actions/options.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×1 等 4 个文件）；AI 7 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-skill-option.ts`×1 等 4 个文件）；检查 7 处（`checks/engine/_checks-skills-4b.ts`×4、`checks/engine/_checks-ai.ts`×1、`checks/engine/_checks-otherwise.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 兴学（sunxiu_xingxue）

- 界孙休（sunxiu_jie） · `sunxiu_xingxue`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以令至多X名角色依次摸一张牌，然后其中手牌数大于体力值的角色依次将一张牌置于牌堆顶（若你拥有技能“宴诛”且未修改过之，则X为你的体力值，否则X为你的体力上限）。
  - 引用：实现 6 处（`src/engine/game-actions/respond-target-pick.ts`×2、`src/engine/turn-end-phase.ts`×2、`src/engine/game-actions/skill-core.ts`×1 等 4 个文件）；AI 3 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-otherwise.ts`×2）；登记：否
- 文本一致性：一致

### 诏缚（sunxiu_zhaofu）

- 界孙休（sunxiu_jie） · `sunxiu_jie_zhaofu`（锁定技（locked）；使用牌时（on_use_card）；主公技）
  - 权威描述：主公技，锁定技，你距离为1的角色视为在其他吴势力角色的攻击范围内。
  - 引用：实现 1 处（`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-state.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界孙休）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 宴诛**（界孙休）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 宴诛**（界孙休）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 宴诛**（界孙休）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 兴学**（界孙休）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **机制 · 诏缚**（界孙休）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 诏缚**（界孙休）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 诏缚**（界孙休）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **模式 · 诏缚**（界孙休）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界孙休（sunxiu_jie）

- 定位：控制 / 减少手牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：菜刀/加伤、额外摸牌
- 技能：宴诛（`sunxiu_yanzhu`）、兴学（`sunxiu_xingxue`）、诏缚（`sunxiu_jie_zhaofu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunxiu_jie
```
