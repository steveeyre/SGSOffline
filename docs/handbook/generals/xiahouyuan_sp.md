---
schema: 3
id: xiahouyuan_sp
name: SP夏侯渊
status: auto-draft
sourceHash: 0af51164246900f926fcb52bef3278ef60e30d4034fec51cc24e49d93e4d3430
---

# SP夏侯渊（xiahouyuan_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP夏侯渊（xiahouyuan_sp）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：7（变体（SP））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`0af511642469`
- 同族其他技能组（技能组不同，不合并）：[夏侯渊 / 界夏侯渊（xiahouyuan）](../generals/xiahouyuan&xiahouyuan_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xiahouyuan_sp.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP夏侯渊（xiahouyuan_sp） | 4 / male / wei | `brawl` | 菜刀 / 多刀 | 神速 | auto-draft |

## 技能组与差异

### 神速（xiahouyuan_sp_shensu）

- SP夏侯渊（xiahouyuan_sp） · `xiahouyuan_sp_shensu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：每轮限一次，一名角色的回合结束后，你可以进行一个使用牌无距离限制的额外回合，在此回合结束时，你将武将牌翻面。
  - 引用：实现 1 处（`src/engine/game-actions/xiahouyuan-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP夏侯渊）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 神速**（SP夏侯渊）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **次数 · 神速**（SP夏侯渊）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 神速**（SP夏侯渊）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **目标 · 神速**（SP夏侯渊）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP夏侯渊（xiahouyuan_sp）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：SP（基武将：夏侯渊（xiahouyuan））
- 技能：神速（`xiahouyuan_sp_shensu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xiahouyuan_sp
```
