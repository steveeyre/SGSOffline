---
schema: 3
id: taishici_sp
name: SP太史慈
status: auto-draft
sourceHash: 04c93e9b8d8dcd72d210715ae82941230e6b8fbe23d7bafd23de2f3dfde9118a
---

# SP太史慈（taishici_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP太史慈（taishici_sp）
- 定位：菜刀 / 加伤
- 合并形态数：1
- 审校优先级：11（变体（SP）；长文本技能：振锋）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`04c93e9b8d8d`
- 同族其他技能组（技能组不同，不合并）：[界太史慈（taishici_jie）](../generals/taishici_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 振锋**：「振锋」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 振锋**：「振锋」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **发动时机 · 饮战**：「饮战」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP太史慈（taishici_sp） | 4 / male / wu | `brawl` | 菜刀 / 加伤 | 振锋、饮战 | auto-draft |

## 技能组与差异

### 振锋（taishici_sp_zhenfeng）

- SP太史慈（taishici_sp） · `taishici_sp_zhenfeng`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你使用杀指定目标时，若其手牌数≥你，你可以获得其一张手牌或弃置其区域内的一张牌；若其手牌数≤你，此杀伤害+1。此杀结算完成后，若你与其的手牌数之差为：0，你对一名其他角色造成1点伤害；1，你失去1点体力并摸1张牌，此杀不计入次数；2，你摸两张牌；3及以上，你回复1点体力。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/taishici-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-card.ts`×3、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 饮战（taishici_sp_yinzhan）

- SP太史慈（taishici_sp） · `taishici_sp_yinzhan`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以将一张手牌当酒使用。若如此做，此阶段你使用的下一张杀伤害-1，下下张杀伤害+1
  - 引用：实现 1 处（`src/engine/game-actions/taishici-sp-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-active.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP太史慈）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 振锋**（SP太史慈）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 振锋**（SP太史慈）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 振锋**（SP太史慈）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **回复 · 振锋**（SP太史慈）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 饮战**（SP太史慈）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 饮战**（SP太史慈）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP太史慈（taishici_sp）

- 定位：菜刀 / 加伤
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：振锋（`taishici_sp_zhenfeng`）、饮战（`taishici_sp_yinzhan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=taishici_sp
```
