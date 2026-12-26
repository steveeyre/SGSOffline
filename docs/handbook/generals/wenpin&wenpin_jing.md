---
schema: 3
id: wenpin
name: 文聘 / 文聘-竞
status: auto-draft
sourceHash: f66f9cf6090b8540ce73d72f974807ce156e22b3ae6b3eca4f2dcd38bbf258ca
---

# 文聘 / 文聘-竞（wenpin）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：文聘（wenpin）、文聘-竞（wenpin_jing）
- 定位：控制 / 控制距离
- 合并形态数：2
- 审校优先级：7（变体（竞））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`f66f9cf6090b`
- 同族其他技能组（技能组不同，不合并）：[SP文聘（wenpin_sp）](../generals/wenpin_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 守御**：「守御」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 守御**：「守御」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 文聘（wenpin） | 4 / male / wei | `classic2013`、`balance`、`balance_ext` | 控制 / 控制距离 | 镇卫 | auto-draft |
| 文聘-竞（wenpin_jing） | 4 / male / wei | `brawl` | 控制 / 控制距离 | 镇卫、守御 | auto-draft |

## 技能组与差异

### 镇卫（wenpin_zhenwei）

- 文聘（wenpin）、文聘-竞（wenpin_jing） · `wenpin_zhenwei`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，对方角色计算与其他己方角色的距离时，始终+1。
  - 引用：实现 1 处（`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-skills-1.ts`×2）；登记：否
- 文本一致性：一致

### 守御（wenpin_yushou）

- 文聘-竞（wenpin_jing） · `wenpin_yushou`（被动技（passive）；on_used_as_target）
  - 权威描述：当一名体力值小于你的其他角色成为另一名其他角色使用【杀】或黑色锦囊牌的唯一目标时，你可以弃置一张牌并选择一项：1.摸一张牌，将此牌转移给你；2.令此牌无效，然后使用者于当前回合结束时重新获得之。
  - 引用：实现 3 处（`src/engine/game-actions/huanjie-skills.ts`×3）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-1.ts`×2、`checks/engine/_checks-spec-optional-49.ts`×2、`checks/engine/_checks-decline-snapshot.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（文聘、文聘-竞）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **机制 · 镇卫**（文聘、文聘-竞）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 镇卫**（文聘、文聘-竞）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **复用 · 镇卫**（文聘）：与 文聘-竞 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **复用 · 镇卫**（文聘-竞）：与 文聘 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 守御**（文聘-竞）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 守御**（文聘-竞）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 守御**（文聘-竞）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **边界 · 守御**（文聘-竞）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 文聘（wenpin）

- 定位：控制 / 控制距离
- 体力/性别/势力：4 / male / wei
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：镇卫（`wenpin_zhenwei`）

### 文聘-竞（wenpin_jing）

- 定位：控制 / 控制距离
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：竞（基武将：文聘（wenpin））
- 技能：镇卫（`wenpin_zhenwei`）、守御（`wenpin_yushou`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wenpin
```
