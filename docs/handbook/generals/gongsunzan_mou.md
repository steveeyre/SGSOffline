---
schema: 3
id: gongsunzan_mou
name: 谋公孙瓒
status: auto-draft
sourceHash: 96175d7cc72511502c009f4a6055ecce0a14b3a592e210d53f61e55bfbb947d7
---

# 谋公孙瓒（gongsunzan_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋公孙瓒（gongsunzan_mou）
- 定位：菜刀 / 加伤
- 合并形态数：1
- 审校优先级：12（变体（谋）；无检查引用：剿狄）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`96175d7cc725`
- 同族其他技能组（技能组不同，不合并）：[公孙瓒（gongsunzan）](../generals/gongsunzan.md)、[SP公孙瓒（gongsunzan_sp）](../generals/gongsunzan_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 剿狄**：「剿狄」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **发动时机 · 保京**：「保京」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋公孙瓒（gongsunzan_mou） | 4 / male / qun | `brawl` | 菜刀 / 加伤 | 剿狄、保京 | auto-draft |

## 技能组与差异

### 剿狄（gongsunzan_mou_jiaodi）

- 谋公孙瓒（gongsunzan_mou） · `gongsunzan_mou_jiaodi`（锁定技（locked）；on_damage_dealt）
  - 权威描述：锁定技，①你的攻击范围为体力值数；②当你使用【杀】指定一名角色为唯一目标时，若其攻击范围不大于/不小于你，你对其造成的伤害+1/弃置其区域内的一张牌，然后获得其一张手牌/额外指定一名角色为目标。
  - 引用：实现 2 处（`src/engine/game-actions/gongsunzan-mou-skills.ts`×1、`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 保京（gongsunzan_mou_baojing）

- 谋公孙瓒（gongsunzan_mou） · `gongsunzan_mou_baojing`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令一名其他角色的攻击范围+1或-1直到你的下个出牌阶段开始。
  - 引用：实现 1 处（`src/engine/game-actions/gongsunzan-mou-skills.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-zero-assert.ts`×3）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋公孙瓒）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 剿狄**（谋公孙瓒）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 剿狄**（谋公孙瓒）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 剿狄**（谋公孙瓒）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 保京**（谋公孙瓒）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 保京**（谋公孙瓒）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 保京**（谋公孙瓒）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋公孙瓒（gongsunzan_mou）

- 定位：菜刀 / 加伤
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：谋（基武将：公孙瓒（gongsunzan））
- 技能：剿狄（`gongsunzan_mou_jiaodi`）、保京（`gongsunzan_mou_baojing`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=gongsunzan_mou
```
