---
schema: 3
id: caiwenji_sp
name: SP蔡文姬
status: auto-draft
sourceHash: 90e9e55f2d8b23dfb016be25a332812c6dbe9dd46fe9b3fe6c75958337a47c08
---

# SP蔡文姬（caiwenji_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP蔡文姬（caiwenji_sp）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：9（变体（SP））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`90e9e55f2d8b`
- 同族其他技能组（技能组不同，不合并）：[界蔡文姬（caiwenji_jie）](../generals/caiwenji_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 陈情**：「陈情」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **代价取舍 · 陈情**：「陈情」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP蔡文姬（caiwenji_sp） | 3 / female / qun | `brawl` | 菜刀 / 多刀 | 陈情、默识 | auto-draft |

## 技能组与差异

### 陈情（caiwenji_sp_chenqing）

- SP蔡文姬（caiwenji_sp） · `caiwenji_sp_chenqing`（被动技（passive）；濒死时（on_dying））
  - 权威描述：每轮限一次，当一名角色进入濒死状态时，你可以令另一名其他角色摸四张牌并弃置四张牌。若其以此法弃置的牌花色均不相同，其视为对前者使用一张【桃】。
  - 引用：实现 6 处（`src/engine/game-actions/responses/slash.ts`×3、`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/activation-preselect.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-15.ts`×3、`checks/engine/_checks-spec-optional-36.ts`×2、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

### 默识（caiwenji_sp_moshi）

- SP蔡文姬（caiwenji_sp） · `caiwenji_sp_moshi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以将一张手牌当你本回合出牌阶段内使用过的第一张基本牌或普通锦囊牌使用，然后你可以将一张手牌当你本回合出牌阶段内使用过的第二张基本牌或普通锦囊牌使用。
  - 引用：实现 8 处（`src/engine/game-actions/responses/slash.ts`×4、`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-spec-optional-42.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP蔡文姬）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 陈情**（SP蔡文姬）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 陈情**（SP蔡文姬）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 陈情**（SP蔡文姬）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 陈情**（SP蔡文姬）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 陈情**（SP蔡文姬）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **回复 · 陈情**（SP蔡文姬）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 默识**（SP蔡文姬）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP蔡文姬（caiwenji_sp）

- 定位：菜刀 / 多刀
- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：陈情（`caiwenji_sp_chenqing`）、默识（`caiwenji_sp_moshi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caiwenji_sp
```
