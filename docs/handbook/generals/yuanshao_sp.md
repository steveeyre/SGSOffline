---
schema: 3
id: yuanshao_sp
name: SP袁绍
status: auto-draft
sourceHash: 92a6828f59b44301f5b77e7f2d28be6116ee5de3a7c3e4ad09e56f4e2c8d061f
---

# SP袁绍（yuanshao_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP袁绍（yuanshao_sp）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：17（变体（SP）；无检查引用：会盟；无检查引用：雄望）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`92a6828f59b4`
- 同族其他技能组（技能组不同，不合并）：[界袁绍（yuanshao_jie）](../generals/yuanshao_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 雄望**：「雄望」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **补牌分配 · 雄望**：「雄望」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP袁绍（yuanshao_sp） | 4 / male / qun | `brawl` | 牌差 / 多摸牌 | 会盟、雄望 | auto-draft |

## 技能组与差异

### 会盟（yuanshao_sp_huimeng）

- SP袁绍（yuanshao_sp） · `yuanshao_sp_huimeng`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为牌的目标时，你可以与使用者同时明置任意张牌，若两者有相同花色，你重铸你所有明置牌或转移此牌的唯一目标。
  - 引用：实现 2 处（`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/yuanshao-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 雄望（yuanshao_sp_xiongwang）

- SP袁绍（yuanshao_sp） · `yuanshao_sp_xiongwang`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，若你使用基本牌和摸两张牌的次数相同，你使用【杀】无次数限制，锦囊牌视为【无中生有】。
  - 引用：实现 2 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/yuanshao-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP袁绍）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 会盟**（SP袁绍）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 会盟**（SP袁绍）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 雄望**（SP袁绍）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 雄望**（SP袁绍）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### SP袁绍（yuanshao_sp）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：会盟（`yuanshao_sp_huimeng`）、雄望（`yuanshao_sp_xiongwang`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yuanshao_sp
```
