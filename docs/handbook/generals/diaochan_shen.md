---
schema: 3
id: diaochan_shen
name: 神貂蝉
status: auto-draft
sourceHash: 8c0b471e706cd61b8dbcf35250c7be689d78752d5e1587c768d741bd33e2e8bb
---

# 神貂蝉（diaochan_shen）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：神貂蝉（diaochan_shen）
- 定位：控制 / 特殊控制
- 合并形态数：1
- 审校优先级：15（变体（神）；长文本技能：迷朦）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`8c0b471e706c`
- 同族其他技能组（技能组不同，不合并）：[貂蝉 / 界貂蝉（diaochan）](../generals/diaochan&diaochan_jie.md)、[SP貂蝉（diaochan_sp）](../generals/diaochan_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：神貂蝉 的子流派是「特殊控制」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **代价取舍 · 神魅**：「神魅」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **使用时机 · 迷朦**：「迷朦」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **补牌分配 · 迷朦**：「迷朦」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 神貂蝉（diaochan_shen） | 3 / female / qun | `brawl` | 控制 / 特殊控制 | 绯祸、神魅、迷朦 | auto-draft |

## 技能组与差异

### 绯祸（diaochan_shen_feihuo）

- 神貂蝉（diaochan_shen） · `diaochan_shen_feihuo`（锁定技（locked）；回合开始时（on_turn_start））
  - 权威描述：锁定技，每轮开始时，你令所有其他角色获得“迷朦”。若有角色“迷朦”可用次数大于2，其所有非锁定技失效。
  - 引用：实现 1 处（`src/engine/game-actions/laiyinger-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-state.ts`×2）；登记：否
- 文本一致性：一致

### 神魅（diaochan_shen_shenmei）

- 神貂蝉（diaochan_shen） · `diaochan_shen_shenmei`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：每轮限一次，一名角色的出牌阶段开始时，你可与其各弃置任意牌，然后若：其弃置的牌不大于你；你弃置的牌包含♥或♠；你们为异性，每满足一项其“迷朦”可发动次数便+1。
  - 引用：实现 1 处（`src/engine/game-actions/laiyinger-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-state.ts`×2）；登记：否
- 文本一致性：一致

### 迷朦（diaochan_shen_mimeng）

- 神貂蝉（diaochan_shen） · `diaochan_shen_mimeng`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，每局游戏限0次，你使用牌指定目标时，改为由神貂蝉选择其视角内等量名此牌的合法的目标，然后其使用之（若其视角内没有合法目标则你继续使用），此牌结算后神貂蝉摸一张牌。当你每回合首次对神貂蝉造成伤害后，本技能可发动次数+1。
  - 引用：实现 2 处（`src/engine/game-actions/laiyinger-skills.ts`×1、`src/engine/skill-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-state.ts`×4）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（神貂蝉）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **机制 · 绯祸**（神貂蝉）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 神魅**（神貂蝉）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **次数 · 神魅**（神貂蝉）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 神魅**（神貂蝉）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · 迷朦**（神貂蝉）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 迷朦**（神貂蝉）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 神貂蝉（diaochan_shen）

- 定位：控制 / 特殊控制
- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：神（基武将：貂蝉（diaochan））
- 技能：绯祸（`diaochan_shen_feihuo`）、神魅（`diaochan_shen_shenmei`）、迷朦（`diaochan_shen_mimeng`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=diaochan_shen
```
