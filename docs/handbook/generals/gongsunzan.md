---
schema: 3
id: gongsunzan
name: 公孙瓒
status: auto-draft
sourceHash: 19043c3e7e96a2874661566e87dd4fedff08b2ef60bf22f677d7734efb92d53b
---

# 公孙瓒（gongsunzan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：公孙瓒（gongsunzan）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：5（无检查引用：义从）
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`19043c3e7e96`
- 同族其他技能组（技能组不同，不合并）：[谋公孙瓒（gongsunzan_mou）](../generals/gongsunzan_mou.md)、[SP公孙瓒（gongsunzan_sp）](../generals/gongsunzan_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 义从**：「义从」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 公孙瓒（gongsunzan） | 4 / male / qun | `brawl` | 菜刀 / 多刀 | 义从 | auto-draft |

## 技能组与差异

### 义从（gongsunzan_yicong）

- 公孙瓒（gongsunzan） · `gongsunzan_yicong`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你使用牌时执行首个可执行项：重铸0张明置基本牌；明置1张牌；摸牌至2张；以上数值+1。
  - 引用：实现 2 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×1、`src/engine/game-actions/yuanshao-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（公孙瓒）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 义从**（公孙瓒）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 公孙瓒（gongsunzan）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：义从（`gongsunzan_yicong`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=gongsunzan
```
