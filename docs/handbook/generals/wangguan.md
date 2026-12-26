---
schema: 3
id: wangguan
name: 王瓘
status: auto-draft
sourceHash: 8f6e7cd9b2705430efe4e6a713582deb90740bf3ade342c7d83bcdd1bba5f6ef
---

# 王瓘（wangguan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：王瓘（wangguan）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：9（无检查引用：失路）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`8f6e7cd9b270`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 失路**：「失路」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **转化优先级 · 失路**：「失路」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 王瓘（wangguan） | 3 / male / wei | `brawl` | 直伤 / 技能直伤 | 谬焰、失路 | auto-draft |

## 技能组与差异

### 谬焰（wangguan_miaoyan）

- 王瓘（wangguan） · `wangguan_miaoyan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：转换技，你可以将一张黑色牌当【火攻】使用，阳：若此牌造成了伤害，你获得本阶段展示过的所有手牌；阴：若此牌没有造成伤害，本轮此技能失效。
  - 引用：实现 8 处（`src/engine/game-actions/wangyun-zu-skills.ts`×6、`src/engine/conversion-skill.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-zero-assert.ts`×2、`checks/engine/_checks-skills-4b.ts`×1）；登记：是
- 文本一致性：一致

### 失路（wangguan_shilu）

- 王瓘（wangguan） · `wangguan_shilu`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，当你受到伤害后，你摸体力值数张牌，然后展示你攻击范围内的一名其他角色的一张手牌并令此牌视为【杀】。
  - 引用：实现 2 处（`src/engine/game-actions/wangguan-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（王瓘）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 谬焰**（王瓘）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 谬焰**（王瓘）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 失路**（王瓘）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 失路**（王瓘）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 失路**（王瓘）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 王瓘（wangguan）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：谬焰（`wangguan_miaoyan`）、失路（`wangguan_shilu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangguan
```
