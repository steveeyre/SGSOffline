---
schema: 3
id: sunchen_shi
name: 势孙綝
status: auto-draft
sourceHash: 4711bf785c4e14397c4cbde95ab04277d8f8c2bd43816375303244d1791e4945
---

# 势孙綝（sunchen_shi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：势孙綝（sunchen_shi）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：11（变体（势）；长文本技能：戮连）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`4711bf785c4e`
- 同族其他技能组（技能组不同，不合并）：[孙綝（sunchen）](../generals/sunchen.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 逆固**：「逆固」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **发动时机 · 逆固**：「逆固」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 戮连**：「戮连」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 势孙綝（sunchen_shi） | 4 / male / wu | `brawl` | 直伤 / 技能直伤 | 逆固、戮连 | auto-draft |

## 技能组与差异

### 逆固（sunchen_shi_nigu）

- 势孙綝（sunchen_shi） · `sunchen_shi_nigu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置任意张花色不同的牌，令攻击范围内的所有角色同时选择是否交给你一张牌，然后你本回合下X次造成的伤害+1（X为以此法选择不交给你牌的角色数）。
  - 引用：实现 7 处（`src/engine/game-actions/skill-resolve.ts`×5、`src/engine/game-actions/responses/direct-damage.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 7 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-nigu.ts`×5、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai.ts`×1 等 4 个文件）；登记：是
- 文本一致性：一致

### 戮连（sunchen_shi_lulian）

- 势孙綝（sunchen_shi） · `sunchen_shi_lulian`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你使用手牌中某种类别的最后一张牌结算完成后，若其中有目标角色：【体力值小于等于你】令此牌指定的所有目标角色进入连环状态；【装备区牌数小于等于你】你摸一张牌。乘势：对一名不为体力值最小的角色造成1点火焰伤害。
  - 引用：实现 3 处（`src/engine/game-actions/expansion-cards.ts`×2、`src/engine/game-actions/responses/direct-damage.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-1b.ts`×3、`checks/engine/_checks-skills-4b.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（势孙綝）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 逆固**（势孙綝）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 逆固**（势孙綝）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 逆固**（势孙綝）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 逆固**（势孙綝）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 逆固**（势孙綝）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 戮连**（势孙綝）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 势孙綝（sunchen_shi）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：势（基武将：孙綝（sunchen））
- 技能：逆固（`sunchen_shi_nigu`）、戮连（`sunchen_shi_lulian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunchen_shi
```
