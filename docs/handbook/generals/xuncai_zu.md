---
schema: 3
id: xuncai_zu
name: 族荀采
status: auto-draft
sourceHash: a428592ab69508fdf1b08fbfe80db6091df9f027a070b28441338a0ea1b9cd7c
---

# 族荀采（xuncai_zu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：族荀采（xuncai_zu）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：23（变体（族）；无检查引用：点盏；无检查引用：还阴）
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`a428592ab695`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 烈誓**：「烈誓」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 烈誓**：「烈誓」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 点盏**：「点盏」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **补牌分配 · 还阴**：「还阴」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **卖血安全线 · 蹈节**：「蹈节」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族荀采（xuncai_zu） | 3 / female / wei | `brawl` | 直伤 / 技能直伤 | 烈誓、点盏、还阴、蹈节 | auto-draft |

## 技能组与差异

### 烈誓（xuncai_zu_lieshi）

- 族荀采（xuncai_zu） · `xuncai_zu_lieshi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以选择一项：1.废除判定区并受到1点火焰伤害；2.弃置所有【闪】；3.弃置所有【杀】。然后令一名其他角色选择其他两项中的一项。
  - 引用：实现 7 处（`src/engine/game-actions/xuncai-zu-skills.ts`×4、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/responses/direct-damage.ts`×1 等 4 个文件）；AI 8 处（`src/engine/ai-play-skill-offers.ts`×6、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 13 处（`checks/engine/_checks-skills-3.ts`×9、`checks/engine/_checks-spec-optional-17.ts`×3、`checks/engine/_legal-check.ts`×1）；登记：是
- 文本一致性：一致

### 点盏（xuncai_zu_dianzhan）

- 族荀采（xuncai_zu） · `xuncai_zu_dianzhan`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你每轮第一次使用一种花色的牌后，你依次执行以下所有项：1.横置此牌的唯一目标；2.重铸此花色的所有手牌。若你均执行，你摸一张牌。
  - 引用：实现 2 处（`src/engine/game-actions/card-play.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 还阴（xuncai_zu_huanyin）

- 族荀采（xuncai_zu） · `xuncai_zu_huanyin`（锁定技（locked）；濒死时（on_dying））
  - 权威描述：锁定技，当你进入濒死状态时，你将手牌摸至四张。
  - 引用：实现 1 处（`src/engine/game-actions/xuncai-zu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 蹈节（xuncai_zu_daojie）

- 族荀采（xuncai_zu） · `xuncai_zu_daojie`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你每回合第一次使用非伤害普通锦囊牌结算结束后，你选择一项：1.失去1点体力；2.失去一个锁定技。然后令一名同族角色获得此牌。
  - 引用：实现 1 处（`src/engine/game-actions/options.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-3.ts`×2、`checks/engine/_legal-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族荀采）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 烈誓**（族荀采）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 烈誓**（族荀采）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 烈誓**（族荀采）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **机制 · 点盏**（族荀采）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **联动 · 点盏**（族荀采）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **留牌 · 点盏**（族荀采）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 还阴**（族荀采）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **机制 · 蹈节**（族荀采）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 蹈节**（族荀采）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 蹈节**（族荀采）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 族荀采（xuncai_zu）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 技能：烈誓（`xuncai_zu_lieshi`）、点盏（`xuncai_zu_dianzhan`）、还阴（`xuncai_zu_huanyin`）、蹈节（`xuncai_zu_daojie`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuncai_zu
```
