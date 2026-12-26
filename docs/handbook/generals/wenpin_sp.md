---
schema: 3
id: wenpin_sp
name: SP文聘
status: auto-draft
sourceHash: 71e084fece0338d58dfade8638d02f2aa7a6c7601100f777682ecec963c5f465
---

# SP文聘（wenpin_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP文聘（wenpin_sp）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：9（变体（SP））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`71e084fece03`
- 同族其他技能组（技能组不同，不合并）：[文聘 / 文聘-竞（wenpin）](../generals/wenpin&wenpin_jing.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 庇部**：「庇部」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **代价取舍 · 庇部**：「庇部」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **卖血安全线 · 金汤**：「金汤」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 金汤**：「金汤」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP文聘（wenpin_sp） | 4 / male / wei | `brawl` | 防御 / 肉盾 | 庇部、金汤 | auto-draft |

## 技能组与差异

### 庇部（wenpin_sp_bibu）

- SP文聘（wenpin_sp） · `wenpin_sp_bibu`（被动技（passive）；on_used_as_target）
  - 权威描述：当你距离1以内的角色每回合首次成为不为你使用的【杀】或普通锦囊牌的唯一目标时，你可以弃置一张牌，将此牌的目标改为你
  - 引用：实现 6 处（`src/engine/game-actions/brawl-card-skills.ts`×2、`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×2）；登记：否
- 文本一致性：一致

### 金汤（wenpin_sp_jintang）

- SP文聘（wenpin_sp） · `wenpin_sp_jintang`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：一名角色的回合结束时，每达成一项，你便摸一张牌：1.本回合没有其他角色受到过伤害；2.你的手牌数不小于体力值。
  - 引用：实现 5 处（`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP文聘）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 庇部**（SP文聘）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 庇部**（SP文聘）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 庇部**（SP文聘）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 庇部**（SP文聘）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 金汤**（SP文聘）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP文聘（wenpin_sp）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：SP（基武将：文聘（wenpin））
- 技能：庇部（`wenpin_sp_bibu`）、金汤（`wenpin_sp_jintang`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wenpin_sp
```
