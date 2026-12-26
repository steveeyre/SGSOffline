---
schema: 3
id: lvboshe
name: 吕伯奢
status: auto-draft
sourceHash: e769362d46656ddc29246c76660e39e1a18e60b827bb8b77aa33664743f720b0
---

# 吕伯奢（lvboshe）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：吕伯奢（lvboshe）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`e769362d4665`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 请君**：「请君」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **转化优先级 · 请君**：「请君」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 吕伯奢（lvboshe） | 3 / male / qun | `brawl` | 控制 / 影响手牌 | 请君、设伏 | auto-draft |

## 技能组与差异

### 请君（lvboshe_qingjun）

- 吕伯奢（lvboshe） · `lvboshe_qingjun`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每轮结束时，你可以令一名其他角色执行一个额外回合，然后你和攻击范围内包含其的角色各摸两张牌并发动“设伏”。此回合结束时：移去所有“伏兵”；未于本回合受到伤害的“设伏”角色各视为对其使用一张【杀】。
  - 引用：实现 5 处（`src/engine/game-actions/lvboshe-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-qingjun.ts`×4、`checks/engine/_checks-spec-optional-23.ts`×2）；登记：否
- 文本一致性：一致

### 设伏（lvboshe_shefu）

- 吕伯奢（lvboshe） · `lvboshe_shefu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以扣置一张牌为“伏兵”，其他角色于你的回合外使用手牌时，你可以移去一张颜色和类别均与之相同的“伏兵”，令之无效。
  - 引用：实现 11 处（`src/engine/game-actions/shefu.ts`×8、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-shefu.ts`×2、`checks/engine/_checks-qingjun.ts`×1、`checks/engine/_checks-spec-optional.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（吕伯奢）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 请君**（吕伯奢）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **结算 · 请君**（吕伯奢）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 请君**（吕伯奢）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 设伏**（吕伯奢）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **边界 · 设伏**（吕伯奢）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 吕伯奢（lvboshe）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：请君（`lvboshe_qingjun`）、设伏（`lvboshe_shefu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lvboshe
```
