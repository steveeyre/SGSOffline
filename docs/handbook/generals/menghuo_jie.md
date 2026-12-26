---
schema: 3
id: menghuo_jie
name: 界孟获
status: auto-draft
sourceHash: 43fccb34ef82dca92f03be05727c3b548b8a35ac8461825f8b4c884a58d333fd
---

# 界孟获（menghuo_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界孟获（menghuo_jie）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：7（变体（界））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`43fccb34ef82`
- 同族其他技能组（技能组不同，不合并）：[孟获（menghuo）](../generals/menghuo.md)、[谋孟获（menghuo_mou）](../generals/menghuo_mou.md)、[SP孟获（menghuo_sp）](../generals/menghuo_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 再起**：「再起」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 再起**：「再起」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界孟获（menghuo_jie） | 4 / male / qun | `brawl` | 防御 / 肉盾 | 祸首、再起 | auto-draft |

## 技能组与差异

### 祸首（menghuo_huoshou）

- 界孟获（menghuo_jie） · `menghuo_jie_huoshou`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，【南蛮入侵】对你无效；当其他角色使用【南蛮入侵】指定目标后，你代替其成为此牌造成的伤害的来源。当其他角色受到【南蛮入侵】造成的伤害时，你可以弃一张牌令此伤害+1。
  - 引用：实现 5 处（`src/engine/game-actions/weizi-skills.ts`×3、`src/engine/game-actions/card-play-tricks.ts`×1、`src/modes/Roguelike/roguelike-campaigns.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/modes/Roguelike/_selfplay-roguelike.ts`×2、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 再起（menghuo_zaiqi）

- 界孟获（menghuo_jie） · `menghuo_jie_zaiqi`（主动技（active）；回合结束时（on_turn_end））
  - 权威描述：弃牌阶段结束时，你可以令至多X名角色各选择一项（X为本回合置入弃牌堆的红色牌数量）：1.摸一张牌；2.令你回复1点体力。
  - 引用：实现 4 处（`src/engine/game-actions/weizi-skills.ts`×4）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-31.ts`×2、`checks/engine/_checks-weizi.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界孟获）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **机制 · 祸首**（界孟获）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **边界 · 祸首**（界孟获）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 再起**（界孟获）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **留牌 · 再起**（界孟获）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **回复 · 再起**（界孟获）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 界孟获（menghuo_jie）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：界（基武将：孟获（menghuo））
- 技能：祸首（`menghuo_jie_huoshou`）、再起（`menghuo_jie_zaiqi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=menghuo_jie
```
