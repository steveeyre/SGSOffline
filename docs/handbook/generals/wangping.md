---
schema: 3
id: wangping
name: 王平
status: auto-draft
sourceHash: ab4dba53e6600ec3ec5e0102820845ba9fd83505c36b8f0f32b336b555fb517d
---

# 王平（wangping）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：王平（wangping）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`ab4dba53e660`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 飞军**：「飞军」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 飞军**：「飞军」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **代价取舍 · 兵略**：「兵略」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 王平（wangping） | 4 / male / shu | `balance_ext`、`brawl` | 牌差 / 多摸牌 | 飞军、兵略 | auto-draft |

## 技能组与差异

### 飞军（wangping_feijun）

- 王平（wangping） · `wangping_feijun`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可弃置任意张牌并选择一名其他角色，然后若其：1.手牌数大于你，你获得其一张牌；2.装备区里的牌数大于你，你弃置其装备区里的一张牌；3.不是此技能上次发动的目标，你摸两张牌。
  - 引用：实现 4 处（`src/engine/game-actions/zhanghe-xing-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×2）；检查 4 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-4b.ts`×2）；登记：是
- 文本一致性：一致

### 兵略（wangping_binglue）

- 王平（wangping） · `wangping_binglue`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：你一次性弃置恰好X张牌名相同的牌后（X为你的体力值），可对一名其他角色造成1点伤害。
  - 引用：实现 4 处（`src/engine/game-actions/zhanghe-xing-skills.ts`×3、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-4b.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（王平）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 飞军**（王平）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 飞军**（王平）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 飞军**（王平）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 兵略**（王平）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 兵略**（王平）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 王平（wangping）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / shu
- 将池：`balance_ext`、`brawl`
- 变体关系：无
- 技能：飞军（`wangping_feijun`）、兵略（`wangping_binglue`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangping
```
