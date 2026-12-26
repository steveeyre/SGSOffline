---
schema: 3
id: chengyu_sp
name: SP程昱
status: auto-draft
sourceHash: 846680c1675d5636852436475a7408870c1fb104e1a537abdd29c0c349b4d81c
---

# SP程昱（chengyu_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP程昱（chengyu_sp）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：9（变体（SP）；长文本技能：贲育）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`846680c1675d`
- 同族其他技能组（技能组不同，不合并）：[程昱（chengyu）](../generals/chengyu.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 贲育**：「贲育」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 贲育**：「贲育」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP程昱（chengyu_sp） | 3 / male / wei | `brawl` | 防御 / 团队保护 | 设伏、贲育 | auto-draft |

## 技能组与差异

### 设伏（chengyu_sp_shefu）

- SP程昱（chengyu_sp） · `chengyu_sp_shefu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以扣置一张牌为“伏兵”，其他角色于你的回合外使用手牌时，你可以移去一张颜色和类别均与之相同的“伏兵”，令之无效。
  - 引用：实现 10 处（`src/engine/game-actions/shefu.ts`×8、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-shefu.ts`×3）；登记：否
- 文本一致性：一致

### 贲育（chengyu_sp_benyu）

- SP程昱（chengyu_sp） · `chengyu_sp_benyu`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，若你的手牌数：小于X，你可以将手牌摸至X张；等于X，你可以令伤害来源所有技能无效直至本回合结束；若你的手牌数大于X，你可以将手牌数调整至X，对伤害来源造成1点伤害（X为伤害来源的手牌数）。
  - 引用：实现 1 处（`src/engine/game-actions/shefu.ts`×1）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-shefu.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP程昱）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 设伏**（SP程昱）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **边界 · 设伏**（SP程昱）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 贲育**（SP程昱）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **边界 · 贲育**（SP程昱）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### SP程昱（chengyu_sp）

- 定位：防御 / 团队保护
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：SP（基武将：程昱（chengyu））
- 技能：设伏（`chengyu_sp_shefu`）、贲育（`chengyu_sp_benyu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chengyu_sp
```
