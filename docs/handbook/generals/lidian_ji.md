---
schema: 3
id: lidian_ji
name: 骥李典
status: auto-draft
sourceHash: 647469523f9e3ccf5bfe4f2b6711179acfb09bf62c1fa8f960db3446efecdfc9
---

# 骥李典（lidian_ji）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：骥李典（lidian_ji）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：8（长文本技能：慨公）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`647469523f9e`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 断津**：「断津」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **使用时机 · 慨公**：「慨公」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 骥李典（lidian_ji） | 3 / male / wei | `brawl` | 控制 / 减少手牌 | 断津、慨公 | auto-draft |

## 技能组与差异

### 断津（lidian_ji_duanjin）

- 骥李典（lidian_ji） · `lidian_ji_duanjin`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用一张基本牌结算完毕后，你可以弃置一名本回合使用过牌的其他角色的一张牌。
  - 引用：实现 8 处（`src/engine/game-actions/responses/control.ts`×5、`src/engine/game-actions/card-play.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-zero-assert.ts`×3、`checks/engine/_checks-spec-optional-12.ts`×2）；登记：否
- 文本一致性：一致

### 慨公（lidian_ji_kaigong）

- 骥李典（lidian_ji） · `lidian_ji_kaigong`（被动技（passive）；on_damage_dealt）
  - 权威描述：每回合限一次，当你对其他角色造成伤害后或者受到其他角色造成的伤害后，你可以选择并展示你或者该角色的至多两张手牌并与牌堆底的等量张牌交换；若此过程中交换的牌至少包含三种花色，你可以使用其中一张牌（不计入次数限制）。
  - 引用：实现 6 处（`src/engine/game-actions/lidian-skills.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/responses/control.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-core.ts`×3、`checks/engine/_checks-skills-16.ts`×2、`checks/engine/_checks-spec-optional-14.ts`×2 等 5 个文件）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（骥李典）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 断津**（骥李典）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 断津**（骥李典）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 慨公**（骥李典）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 慨公**（骥李典）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 慨公**（骥李典）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 骥李典（lidian_ji）

- 定位：控制 / 减少手牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：断津（`lidian_ji_duanjin`）、慨公（`lidian_ji_kaigong`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lidian_ji
```
