---
schema: 3
id: gongsunzan_sp
name: SP公孙瓒
status: auto-draft
sourceHash: c90ae6c850da5d5758aad2de8549fef2ca49d582c2766d1cca17d0a6dde86532
---

# SP公孙瓒（gongsunzan_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP公孙瓒（gongsunzan_sp）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：5（变体（SP））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`c90ae6c850da`
- 同族其他技能组（技能组不同，不合并）：[谋公孙瓒（gongsunzan_mou）](../generals/gongsunzan_mou.md)、[公孙瓒（gongsunzan）](../generals/gongsunzan.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 趫猛**：「趫猛」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP公孙瓒（gongsunzan_sp） | 4 / male / qun | `brawl` | 菜刀 / 强中 | 趫猛 | auto-draft |

## 技能组与差异

### 趫猛（gongsunzan_sp_qiaomeng）

- SP公孙瓒（gongsunzan_sp） · `gongsunzan_sp_qiaomeng`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用基本牌/黑色牌/伤害牌后，你可以摸一张牌并明置之，令你下次使用牌须满足剩余项，无剩余项则将一项改为“明置牌”。
  - 引用：实现 2 处（`src/engine/game-actions/lvdai-zhugeshan-skills.ts`×1、`src/engine/game-actions/qiaomeng-predicates.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP公孙瓒）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 趫猛**（SP公孙瓒）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 趫猛**（SP公孙瓒）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### SP公孙瓒（gongsunzan_sp）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：SP（基武将：公孙瓒（gongsunzan））
- 技能：趫猛（`gongsunzan_sp_qiaomeng`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=gongsunzan_sp
```
