---
schema: 3
id: zhangmancheng
name: 张曼成
status: auto-draft
sourceHash: f968b84f003e0f8bd17b3f4acc03a50a2b6d401d8ffc50e46fd6aeb5ba8698be
---

# 张曼成（zhangmancheng）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：张曼成（zhangmancheng）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：8
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`f968b84f003e`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 掠城**：「掠城」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 螽集**：「螽集」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张曼成（zhangmancheng） | 4 / male / qun | `brawl` | 菜刀 / 多刀 | 掠城、螽集 | auto-draft |

## 技能组与差异

### 掠城（zhangmancheng_luecheng）

- 张曼成（zhangmancheng） · `zhangmancheng_luecheng`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择一名其他角色并标记所有手牌中的【杀】，令你本回合对其使用标记过的【杀】无次数限制，然后此回合结束时，其展示所有手牌，若其中有【杀】，其可以对你依次使用这些【杀】。
  - 引用：实现 1 处（`src/engine/game-actions/jiangwei-sp-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-state.ts`×3）；登记：否
- 文本一致性：一致

### 螽集（zhangmancheng_zhongji）

- 张曼成（zhangmancheng） · `zhangmancheng_zhongji`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用牌时，若你没有与此牌花色相同的手牌，你可以将手牌摸至体力上限，然后弃置X张牌（X为你本回合发动此技能的次数）。
  - 引用：实现 1 处（`src/engine/game-actions/jiangwei-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张曼成）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 掠城**（张曼成）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 掠城**（张曼成）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 螽集**（张曼成）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 螽集**（张曼成）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 螽集**（张曼成）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 张曼成（zhangmancheng）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：掠城（`zhangmancheng_luecheng`）、螽集（`zhangmancheng_zhongji`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangmancheng
```
