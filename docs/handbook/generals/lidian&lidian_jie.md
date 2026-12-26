---
schema: 3
id: lidian
name: 李典 / 界李典
status: auto-draft
sourceHash: 5d8b633c87cafe3b9cd3a463a58d26d8040b661cca6d6657a571ec02a1fd4853
---

# 李典 / 界李典（lidian）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：李典（lidian）、界李典（lidian_jie）
- 定位：牌差 / 多摸牌
- 合并形态数：2
- 审校优先级：7（变体（界））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`5d8b633c87ca`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「忘隙」上的文本/数值不同（涉及 界李典、李典）：哪些操作可共用、哪些必须按形态分开？
- [ ] **判定与控顶 · 恂恂**：「恂恂」的判定/控顶策略：什么时候改判或控顶，哪些判定值得交牌？
- [ ] **补牌分配 · 恂恂**：「恂恂」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **给牌目标 · 忘隙**：「忘隙」的给牌/分配目标：给谁、给什么、自己至少留几张？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 李典（lidian） | 3 / male / wei | `balance`、`balance_ext` | 牌差 / 多摸牌 | 恂恂、忘隙 | auto-draft |
| 界李典（lidian_jie） | 3 / male / wei | `brawl` | 牌差 / 多摸牌 | 恂恂、忘隙 | auto-draft |

## 技能组与差异

### 恂恂（lidian_xunxun）

- 李典（lidian）、界李典（lidian_jie） · `lidian_xunxun`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段开始时，你可以观看牌堆顶四张牌，将其中两张以任意顺序置于牌堆顶，其余置于牌堆底。
  - 引用：实现 5 处（`src/engine/turn-phase-flow.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-lidian.ts`×4、`checks/engine/_checks-spec-optional-38.ts`×2）；登记：否
- 文本一致性：一致

### 忘隙（lidian_wangxi）

- 界李典（lidian_jie） · `lidian_jie_wangxi`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你对其他角色造成1点伤害后，或受到其他角色造成的1点伤害后，你可以摸两张牌，然后交给其一张牌。
  - 引用：实现 10 处（`src/engine/game-actions/lidian-skills.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/respond-skill-activate.ts`×2 等 4 个文件）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 12 处（`checks/engine/_checks-lidian.ts`×8、`checks/engine/_skill-confirm-policy.ts`×2、`checks/engine/_variant-text-data.ts`×2）；登记：否
- 李典（lidian） · `lidian_wangxi`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你对其他角色造成1点伤害后，或受到其他角色造成的1点伤害后，你可以与其各摸一张牌。
  - 引用：实现 4 处（`src/engine/game-actions/lidian-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-lidian.ts`×3、`checks/engine/_skill-confirm-policy.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（李典、界李典）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 恂恂**（李典、界李典）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **复用 · 恂恂**（李典）：与 界李典 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 忘隙**（李典、界李典）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **复用 · 恂恂**（界李典）：与 李典 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 李典（lidian）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / wei
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：恂恂（`lidian_xunxun`）、忘隙（`lidian_wangxi`）

### 界李典（lidian_jie）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：界（基武将：李典（lidian））
- 技能：恂恂（`lidian_xunxun`）、忘隙（`lidian_jie_wangxi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lidian
```
