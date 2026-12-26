---
schema: 3
id: zhaoyan_sp
name: SP赵俨
status: auto-draft
sourceHash: ee711836085e6cb20e10c1134058b2aad2bfd4d876f7708a126179e1b0a4602f
---

# SP赵俨（zhaoyan_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP赵俨（zhaoyan_sp）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：9（变体（SP））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`ee711836085e`
- 同族其他技能组（技能组不同，不合并）：[赵俨（zhaoyan）](../generals/zhaoyan.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 抚宁**：「抚宁」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 抚宁**：「抚宁」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **转化优先级 · 秉纪**：「秉纪」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 秉纪**：「秉纪」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP赵俨（zhaoyan_sp） | 3 / male / wei | `brawl` | 菜刀 / 多刀 | 抚宁、秉纪 | auto-draft |

## 技能组与差异

### 抚宁（zhaoyan_sp_funing）

- SP赵俨（zhaoyan_sp） · `zhaoyan_sp_funing`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用一张牌时，你可以摸两张牌，弃置X张牌（X为本回合此技能发动次数）。
  - 引用：实现 8 处（`src/engine/game-actions/card-play-tail.ts`×3、`src/engine/game-actions/skill-asks-branches.ts`×2、`src/engine/activation-preselect.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-4b.ts`×1）；登记：否
- 文本一致性：一致

### 秉纪（zhaoyan_sp_bingji）

- SP赵俨（zhaoyan_sp） · `zhaoyan_sp_bingji`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段每种花色限一次，若你有手牌且花色均相同，你可以展示所有手牌，视为对一名其他角色使用一张【桃】或不计入次数限制的【杀】。
  - 引用：实现 2 处（`src/engine/game-actions/zhaoyan-sp-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 6 处（`src/engine/local-ai-play-tail.ts`×5、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-4b.ts`×2）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP赵俨）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 抚宁**（SP赵俨）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 抚宁**（SP赵俨）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 秉纪**（SP赵俨）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 秉纪**（SP赵俨）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 秉纪**（SP赵俨）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 秉纪**（SP赵俨）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **回复 · 秉纪**（SP赵俨）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP赵俨（zhaoyan_sp）

- 定位：菜刀 / 多刀
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：SP（基武将：赵俨（zhaoyan））
- 技能：抚宁（`zhaoyan_sp_funing`）、秉纪（`zhaoyan_sp_bingji`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhaoyan_sp
```
