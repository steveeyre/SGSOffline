---
schema: 3
id: zhangren
name: 张任
status: auto-draft
sourceHash: 48d7b0faeb57d1038044ec9de23bc32344fe100d0f578dfb50f2ea4579ecf39f
---

# 张任（zhangren）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：张任（zhangren）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：4
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`48d7b0faeb57`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 穿心**：「穿心」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张任（zhangren） | 4 / male / qun | `brawl` | 菜刀 / 多刀 | 伏匿、穿心 | auto-draft |

## 技能组与差异

### 伏匿（zhangren_funi）

- 张任（zhangren） · `zhangren_funi`（锁定技（locked）；回合开始时（on_turn_start））
  - 权威描述：锁定技，你的攻击范围始终为0；每轮开始时，你令任意名角色获得共计X张【影】（X为存活角色数的一半，向上取整）；当一张【影】被置入弃牌堆时，令你本回合使用牌无距离限制且不能被响应。
  - 引用：实现 1 处（`src/engine/game-actions/zhangren-caofang-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-zhangfei-sp.ts`×1）；登记：否
- 文本一致性：一致

### 穿心（zhangren_chuanxin）

- 张任（zhangren） · `zhangren_chuanxin`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：一名角色结束阶段，你可以将一张牌当伤害值+X的【杀】使用（X为当前目标本回合回复过的体力值）。
  - 引用：实现 1 处（`src/engine/game-actions/zhangren-caofang-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-zhangfei-sp.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张任）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 伏匿**（张任）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 伏匿**（张任）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 穿心**（张任）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **回复 · 穿心**（张任）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 张任（zhangren）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：伏匿（`zhangren_funi`）、穿心（`zhangren_chuanxin`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangren
```
