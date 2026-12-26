---
schema: 3
id: xiahoushi
name: 界夏侯氏
status: auto-draft
sourceHash: 3dc3f06e2ea8e84f1d1ed0aa756593dc33074dc10491e35356c8b3181b812147
---

# 界夏侯氏（xiahoushi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界夏侯氏（xiahoushi）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：10（变体（界）；无检查引用：燕语）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`3dc3f06e2ea8`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 樵拾**：「樵拾」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **发动时机 · 燕语**：「燕语」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 燕语**：「燕语」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界夏侯氏（xiahoushi） | 3 / female / shu | `brawl` | 辅助 / 条件补牌 | 樵拾、燕语 | auto-draft |

## 技能组与差异

### 樵拾（xiahoushi_qiaoshi）

- 界夏侯氏（xiahoushi） · `xiahoushi_qiaoshi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每个结束阶段，你可以与当前回合角色各摸一张牌。然后若其与你手牌数不相等，此技能本轮失效。
  - 引用：实现 5 处（`src/engine/game-actions/caoying-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-4b.ts`×2、`checks/engine/_skill-confirm-policy.ts`×2、`checks/engine/_checks-spec-optional-6.ts`×1）；登记：否
- 文本一致性：一致

### 燕语（xiahoushi_yanyu）

- 界夏侯氏（xiahoushi） · `xiahoushi_yanyu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以重铸【杀】。出牌阶段结束时，若你本阶段失去过至少两张【杀】，你可以令一名男性角色摸两张牌。
  - 引用：实现 6 处（`src/engine/game-actions/skill-use.ts`×2、`src/engine/game-actions/caoying-skills.ts`×1、`src/engine/hand-tendency.ts`×1 等 5 个文件）；AI 4 处（`src/engine/ai-play-skill-offers.ts`×3、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界夏侯氏）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **留牌**（界夏侯氏）：依赖【杀】：留牌与摸牌计划要保证有杀可用；火杀/雷杀/冰杀/刺杀都按【杀】族口径计算。
- **风险**（界夏侯氏）：3 血无防侧写：前期优先保命与留【闪】/防具，不要把自己当肉盾。
- **时机 · 樵拾**（界夏侯氏）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 燕语**（界夏侯氏）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界夏侯氏（xiahoushi）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / female / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：需【杀】、3血无防
- 技能：樵拾（`xiahoushi_qiaoshi`）、燕语（`xiahoushi_yanyu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xiahoushi
```
