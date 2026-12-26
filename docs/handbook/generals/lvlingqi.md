---
schema: 3
id: lvlingqi
name: 吕玲绮
status: auto-draft
sourceHash: f3984097a476bd9ecc5fec5cdab9c1bae7c9337ba5a71d40adc47416c2686979
---

# 吕玲绮（lvlingqi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：吕玲绮（lvlingqi）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：4
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`f3984097a476`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/lvlingqi.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 吕玲绮（lvlingqi） | 4 / female / qun | `brawl` | 菜刀 / 多刀 | 帼武、妆戎 | auto-draft |

## 技能组与差异

### 帼武（lvlingqi_guowu）

- 吕玲绮（lvlingqi） · `lvlingqi_guowu`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以展示所有手牌，若包含的类别数不小于：1，你从弃牌堆中获得一张【杀】；2，你本阶段使用牌无距离限制；3，你本阶段使用【杀】或普通锦囊牌可以多指定至多两个目标。
  - 引用：实现 1 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-state.ts`×2）；登记：否
- 文本一致性：一致

### 妆戎（lvlingqi_zhuangrong）

- 吕玲绮（lvlingqi） · `lvlingqi_zhuangrong`（awakened；回合结束时（on_turn_end））
  - 权威描述：觉醒技，一名角色的回合结束时，若你的手牌数或体力值为1，你减1点体力上限，将体力值回复至体力上限并将手牌摸至体力上限，然后你获得技能“神威”和“无双”。
  - 引用：实现 1 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（吕玲绮）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 帼武**（吕玲绮）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **目标 · 帼武**（吕玲绮）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 妆戎**（吕玲绮）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **回复 · 妆戎**（吕玲绮）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 吕玲绮（lvlingqi）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / female / qun
- 将池：`brawl`
- 变体关系：无
- 技能：帼武（`lvlingqi_guowu`）、妆戎（`lvlingqi_zhuangrong`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lvlingqi
```
