---
schema: 3
id: yanfuren
name: 严夫人
status: auto-draft
sourceHash: 4148eeada798c956f18b8f2c130627043eac6ebec37458b71047c255bb9a8c28
---

# 严夫人（yanfuren）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：严夫人（yanfuren）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：6
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`4148eeada798`
- 同族其他技能组（技能组不同，不合并）：[SP严夫人（yanfuren_sp）](../generals/yanfuren_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 保城**：「保城」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 严夫人（yanfuren） | 3 / female / qun | `brawl` | 菜刀 / 多刀 | 保城、长醉 | auto-draft |

## 技能组与差异

### 保城（yanfuren_baocheng）

- 严夫人（yanfuren） · `yanfuren_baocheng`（被动技（passive）；on_used_as_target）
  - 权威描述：与你距离1以内的角色每回合首次成为【杀】的唯一目标后，你可以将之改为【兵临城下】；此牌亮出♥牌时，你可令其获得这些♥牌，然后此牌再亮出两倍获得数量的牌（可重复获得）。
  - 引用：实现 6 处（`src/engine/game-actions/yanfuren-skills.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-yanfuren.ts`×6）；登记：否
- 文本一致性：一致

### 长醉（yanfuren_changzui）

- 严夫人（yanfuren） · `yanfuren_changzui`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你的【酒】对一回合内的【杀】均生效；你可以将装备牌当【酒】使用。
  - 引用：实现 3 处（`src/engine/game-actions/yanfuren-skills.ts`×3）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-yanfuren.ts`×4）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（严夫人）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 保城**（严夫人）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 保城**（严夫人）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 保城**（严夫人）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 长醉**（严夫人）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 严夫人（yanfuren）

- 定位：菜刀 / 多刀
- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：无
- 技能：保城（`yanfuren_baocheng`）、长醉（`yanfuren_changzui`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yanfuren
```
