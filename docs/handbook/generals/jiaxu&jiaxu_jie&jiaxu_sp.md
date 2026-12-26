---
schema: 3
id: jiaxu
name: 贾诩 / 界贾诩 / SP贾诩
status: auto-draft
sourceHash: 1e80e0372c5a681c9918f7f91fc33d53fb8c47883fbd5c0c4f24e2075e7873fd
---

# 贾诩 / 界贾诩 / SP贾诩（jiaxu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：贾诩（jiaxu）、界贾诩（jiaxu_jie）、SP贾诩（jiaxu_sp）
- 定位：直伤 / 技能直伤
- 合并形态数：3
- 审校优先级：13（变体（界）；变体（SP））
- 需作者确认：6 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`1e80e0372c5a`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「完杀、乱武、帷幕」上的文本/数值不同（涉及 界贾诩、贾诩、SP贾诩）：哪些操作可共用、哪些必须按形态分开？
- [ ] **卖血安全线 · 乱武**：「乱武」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **使用时机 · 乱武**：「乱武」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **卖血安全线 · 帷幕**：「帷幕」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **转化优先级 · 完杀**：「完杀」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **补牌分配 · 完杀**：「完杀」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 贾诩（jiaxu） | 3 / male / qun | `classic2013`、`balance`、`balance_ext` | 直伤 / 技能直伤 | 完杀、乱武、帷幕 | auto-draft |
| 界贾诩（jiaxu_jie） | 3 / male / qun | `brawl` | 直伤 / 技能直伤 | 完杀、乱武、帷幕 | auto-draft |
| SP贾诩（jiaxu_sp） | 3 / male / qun | `brawl` | 直伤 / 技能直伤 | 完杀、帷幕、乱武 | auto-draft |

## 技能组与差异

### 完杀（jiaxu_wansha）

- 界贾诩（jiaxu_jie） · `jiaxu_jie_wansha`（锁定技（locked）；濒死时（on_dying））
  - 权威描述：锁定技，你的回合内，当一名角色进入濒死状态时，你令除你和其以外的角色不能对其使用【桃】且所有非锁定技失效直到此次濒死结算结束。
  - 引用：实现 5 处（`src/engine/general-meta.ts`×3、`src/engine/game-actions/jiaxu-skills.ts`×1、`src/engine/skill-state.ts`×1）；AI 3 处（`src/engine/ai-respond-branches.ts`×1、`src/engine/local-ai-play.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-ai.ts`×1）；登记：否
- 贾诩（jiaxu） · `jiaxu_wansha`（锁定技（locked）；濒死时（on_dying））
  - 权威描述：锁定技，你的回合内，不处于濒死状态的其他角色不能使用【桃】。
  - 引用：实现 4 处（`src/engine/general-meta.ts`×3、`src/engine/game-actions/jiaxu-skills.ts`×1）；AI 3 处（`src/engine/ai-respond-branches.ts`×1、`src/engine/local-ai-play.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-ai.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 乱武（jiaxu_luanwu）

- 界贾诩（jiaxu_jie） · `jiaxu_jie_luanwu`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可以令所有其他角色依次选择一项：1.对其攻击范围内距离最近的另一名角色使用一张【杀】；2.失去1点体力。所有结算结束后，你可以视为使用一张无距离限制的【杀】。
  - 引用：实现 9 处（`src/engine/game-actions/skill-use.ts`×6、`src/engine/game-actions/skill-core.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 9 处（`src/engine/local-ai-play.ts`×7、`src/engine/local-ai.ts`×2）；检查 11 处（`checks/engine/_checks-ai-b.ts`×2、`checks/engine/_checks-skills-1b.ts`×2、`checks/engine/_checks-skills-6.ts`×2 等 6 个文件）；登记：否
- 贾诩（jiaxu）、SP贾诩（jiaxu_sp） · `jiaxu_luanwu`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可令所有其他角色依次选择：对距离最近的另一名角色使用一张【杀】，或失去1点体力。
  - 引用：实现 8 处（`src/engine/game-actions/skill-use.ts`×5、`src/engine/game-actions/skill-core.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×2）；检查 10 处（`checks/engine/_checks-ai-b.ts`×2、`checks/engine/_checks-skills-1b.ts`×2、`checks/engine/_checks-skills-6.ts`×2 等 6 个文件）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 帷幕（jiaxu_weimu）

- 界贾诩（jiaxu_jie） · `jiaxu_jie_weimu`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，①你不能成为黑色锦囊牌的目标；②当你于回合内受到伤害时，防止此伤害并摸伤害值的两倍数量的牌。
  - 引用：实现 4 处（`src/engine/game-actions/base.ts`×2、`src/engine/game-actions/jiaxu-skills.ts`×1、`src/engine/general-meta.ts`×1）；AI 8 处（`src/engine/local-ai.ts`×3、`src/engine/ai-respond-helpers.ts`×2、`src/engine/local-ai-play.ts`×2 等 4 个文件）；检查 3 处（`checks/engine/_variant-text-data.ts`×2、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 贾诩（jiaxu） · `jiaxu_weimu`（锁定技（locked）；on_used_as_target）
  - 权威描述：锁定技，你不能被选择为黑色锦囊牌的目标。
  - 引用：实现 2 处（`src/engine/game-actions/base.ts`×1、`src/engine/general-meta.ts`×1）；AI 5 处（`src/engine/local-ai.ts`×2、`src/engine/ai-respond-helpers.ts`×1、`src/engine/ai-skill-option.ts`×1 等 4 个文件）；检查 1 处（`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 完杀（jiaxu_sp_wansha）

- SP贾诩（jiaxu_sp） · `jiaxu_sp_wansha`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你的回合内，除濒死角色外，所有其他角色的红色基本牌均视为【杀】，且使用时你摸两张牌。
  - 引用：实现 1 处（`src/engine/game-actions/jiaxu-sp-skills.ts`×1）；AI 3 处（`src/engine/ai-respond-branches.ts`×1、`src/engine/local-ai-play.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-6.ts`×1）；登记：否
- 文本一致性：一致

### 帷幕（jiaxu_sp_weimu）

- SP贾诩（jiaxu_sp） · `jiaxu_sp_weimu`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可以将一张黑色非锦囊牌当【借刀杀人】使用。黑色锦囊牌对你无效。
  - 引用：实现 2 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/card-use.ts`×1）；AI 5 处（`src/engine/local-ai.ts`×2、`src/engine/ai-respond-helpers.ts`×1、`src/engine/local-ai-play-candidates.ts`×1 等 4 个文件）；检查 1 处（`checks/engine/_checks-skills-6.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（贾诩、界贾诩、SP贾诩）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **机制 · 完杀**（贾诩、界贾诩、SP贾诩）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **回复 · 完杀**（贾诩、界贾诩）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 乱武**（贾诩、界贾诩、SP贾诩）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 乱武**（贾诩、界贾诩、SP贾诩）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 乱武**（贾诩、界贾诩、SP贾诩）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **代价 · 乱武**（贾诩、界贾诩、SP贾诩）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **目标 · 乱武**（贾诩、界贾诩、SP贾诩）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **复用 · 乱武**（贾诩）：与 SP贾诩 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **机制 · 帷幕**（贾诩、界贾诩）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 帷幕**（贾诩、界贾诩、SP贾诩）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **结算 · 乱武**（界贾诩）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **边界 · 帷幕**（界贾诩、SP贾诩）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **结算 · 完杀**（SP贾诩）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 完杀**（SP贾诩）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 帷幕**（SP贾诩）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **复用 · 乱武**（SP贾诩）：与 贾诩 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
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

### 贾诩（jiaxu）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / male / qun
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：完杀（`jiaxu_wansha`）、乱武（`jiaxu_luanwu`）、帷幕（`jiaxu_weimu`）

### 界贾诩（jiaxu_jie）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：界（基武将：贾诩（jiaxu））
- 技能：完杀（`jiaxu_jie_wansha`）、乱武（`jiaxu_jie_luanwu`）、帷幕（`jiaxu_jie_weimu`）

### SP贾诩（jiaxu_sp）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：SP（基武将：贾诩（jiaxu））
- 技能：完杀（`jiaxu_sp_wansha`）、帷幕（`jiaxu_sp_weimu`）、乱武（`jiaxu_luanwu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=jiaxu
```
