---
schema: 3
id: zhangrang_xing
name: 星张让
status: auto-draft
sourceHash: 4ea3713b878d6018773b0ab0e618eca21a1cfccc7a5c49e844991c2bfba77d43
---

# 星张让（zhangrang_xing）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：星张让（zhangrang_xing）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：8
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`4ea3713b878d`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 令色**：「令色」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **转化优先级 · 令色**：「令色」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 星张让（zhangrang_xing） | 3 / male / qun | `brawl` | 控制 / 减少手牌 | 蠹害、令色 | auto-draft |

## 技能组与差异

### 蠹害（zhangrang_xing_duhai）

- 星张让（zhangrang_xing） · `zhangrang_xing_duhai`（被动技（passive）；on_used_as_target）
  - 权威描述：你成为其他角色使用牌的目标后，你可以选择一种花色，然后令其增加此花色的“蠹”标记。该角色的回合结束时，若其手牌中有与“蠹”花色相同的牌，则其失去对应花色数点体力，然后移去这些花色的“蠹”。
  - 引用：实现 1 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

### 令色（zhangrang_xing_lingse）

- 星张让（zhangrang_xing） · `zhangrang_xing_lingse`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可交给一名其他角色1张牌，然后随机获得该角色与此牌类型相同的2张牌，不足两张则视为其对你使用1张【杀】。若此【杀】造成伤害，则视为此技能未发动过。
  - 引用：实现 1 处（`src/engine/game-actions/brawl-active-new-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（星张让）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 蠹害**（星张让）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 蠹害**（星张让）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 令色**（星张让）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 令色**（星张让）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 令色**（星张让）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 星张让（zhangrang_xing）

- 定位：控制 / 减少手牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：蠹害（`zhangrang_xing_duhai`）、令色（`zhangrang_xing_lingse`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangrang_xing
```
