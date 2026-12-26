---
schema: 3
id: buzhi
name: 步骘
status: auto-draft
sourceHash: 2a184f95af06687d3f21c48d37fee47548d4fe6d596dd0141d780e4b6a4fee64
---

# 步骘（buzhi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：步骘（buzhi）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`2a184f95af06`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 弘德**：「弘德」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 弘德**：「弘德」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **发动时机 · 定叛**：「定叛」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 定叛**：「定叛」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 步骘（buzhi） | 3 / male / wu | `brawl` | 辅助 / 条件补牌 | 弘德、定叛 | auto-draft |

## 技能组与差异

### 弘德（buzhi_hongde）

- 步骘（buzhi） · `buzhi_hongde`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：当你一次性获得或失去至少两张牌时，你可以令一名角色摸一张牌或弃置一张牌。
  - 引用：实现 7 处（`src/engine/game-actions/buzhi-skills.ts`×6、`src/engine/activation-preselect.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-buzhi.ts`×2、`checks/engine/_checks-spec-optional-10.ts`×2、`checks/engine/_checks-skills-4b.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 定叛（buzhi_dingpan）

- 步骘（buzhi） · `buzhi_dingpan`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限X次（X为你本回合使用过的类别数），你可以令一名装备区有牌的角色摸一张牌并选择一项：1.你弃置其两张牌；2.收回装备区所有牌，然后你对其造成1点伤害。
  - 引用：实现 6 处（`src/engine/game-actions/buzhi-skills.ts`×5、`src/engine/activation-preselect.ts`×1）；AI 7 处（`src/engine/local-ai-play-candidates.ts`×3、`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-buzhi.ts`×6、`checks/engine/_checks-xunshu-zu.ts`×2、`checks/engine/_checks-ai.ts`×1 等 4 个文件）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（步骘）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 弘德**（步骘）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **代价 · 弘德**（步骘）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 定叛**（步骘）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 定叛**（步骘）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 步骘（buzhi）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：弘德（`buzhi_hongde`）、定叛（`buzhi_dingpan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=buzhi
```
