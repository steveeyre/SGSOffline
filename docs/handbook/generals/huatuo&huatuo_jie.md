---
schema: 3
id: huatuo
name: 华佗 / 界华佗
status: auto-draft
sourceHash: 1400654244feaa8e2b8851d22b554a878f63b7b154af53a06433568e21b60c87
---

# 华佗 / 界华佗（huatuo）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：华佗（huatuo）、界华佗（huatuo_jie）
- 定位：回复
- 合并形态数：2
- 审校优先级：14（无检查引用：急救；变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`1400654244fe`
- 同族其他技能组（技能组不同，不合并）：[SP华佗（huatuo_sp）](../generals/huatuo_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/huatuo.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 华佗（huatuo） | 3 / male / qun | `classic2013`、`balance`、`balance_ext` | 回复 | 急救、青囊 | auto-draft |
| 界华佗（huatuo_jie） | 3 / male / qun | `brawl` | 回复 | 急救、青囊、普济 | auto-draft |

## 技能组与差异

### 急救（huatuo_jijiu）

- 华佗（huatuo）、界华佗（huatuo_jie） · `huatuo_jijiu`（被动技（passive）；濒死时（on_dying））
  - 权威描述：你的回合外，你可以将一张红色牌当【桃】使用。
  - 引用：实现 3 处（`src/engine/hand-tendency.ts`×2、`src/engine/game-actions/respond-confirm.ts`×1）；AI 6 处（`src/engine/ai-synergy.ts`×3、`src/engine/ai-forecast.ts`×1、`src/engine/ai-respond-helpers.ts`×1 等 4 个文件）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 青囊（huatuo_qingnang）

- 界华佗（huatuo_jie） · `huatuo_jie_qingnang`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置一张手牌，令一名角色回复1点体力。若你弃置的牌为红色，你本阶段可以再次发动此技能（每名角色每阶段限一次）。
  - 引用：实现 11 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/general-playbook.ts`×2、`src/engine/skill-state.ts`×2 等 6 个文件）；AI 4 处（`src/engine/local-ai-play.ts`×2、`src/engine/local-ai.ts`×2）；检查 14 处（`checks/modes/Roguelike/_selfplay-roguelike.ts`×4、`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2 等 6 个文件）；登记：否
- 华佗（huatuo） · `huatuo_qingnang`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置一张手牌，令一名已受伤的角色回复1点体力。
  - 引用：实现 9 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/general-playbook.ts`×2、`src/engine/general-meta.ts`×1 等 5 个文件）；AI 4 处（`src/engine/local-ai-play.ts`×2、`src/engine/local-ai.ts`×2）；检查 8 处（`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-1.ts`×1 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 普济（huatuo_puji）

- 界华佗（huatuo_jie） · `huatuo_jie_puji`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你对一名角色使用【桃】后，你令目标角色选择是否重铸一张黑色牌，然后其可以展示所有手牌，若均为红色，你摸一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/huatuo-jie-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-1.ts`×1、`checks/engine/_checks-zhouyu-jie.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 急救：回合外把红色牌当桃使用，优先救自己或核心队友；装备区的红色装备也能急救，手牌溢出时可把红装备先装上当隐形桃。
- 急救限制：自己回合内不能发动急救，火攻自己或卖血队友前先确认有桃/酒，不要制造无法自救的濒死。
- 青囊：优先给受伤的核心或自己回血；界华佗弃红牌触发再次发动，每名角色每阶段限一次，先给最危险/最核心者；能用黑牌青囊时优先用黑牌，把红牌留给急救。
- 留牌：手牌上限低，回合外尽量留红牌+闪，不要为输出把红牌用光；给牌类队友（刘备、曹叡等）可给华佗补红牌。
- 卖血/回复：给郭嘉、荀彧等卖血队友回血前，确认其还能继续触发受伤技能；不要给满血角色浪费青囊。
- 先保命再救人：多存防御牌避免被压血线，再存红牌（尤其红装备）用于急救。

来源：[界华佗青囊与急救使用技巧（小米游戏中心）](https://test-game.xiaomi.com/viewpoint/1195705742_1797484333486_100)、[三国杀界华佗使用攻略（3DM手游）](https://shouyou.3dmgame.com/gl/52926.html)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（华佗、界华佗）：桃与回复优先保证自己/核心队友不进斩杀线，注意手牌上限与溢出。
- **时机 · 急救**（华佗、界华佗）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 急救**（华佗、界华佗）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **回复 · 急救**（华佗、界华佗）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **复用 · 急救**（华佗）：与 界华佗 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 青囊**（华佗、界华佗）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 青囊**（华佗、界华佗）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 青囊**（华佗、界华佗）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **回复 · 青囊**（华佗、界华佗）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **复用 · 急救**（界华佗）：与 华佗 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **留牌 · 青囊**（界华佗）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 普济**（界华佗）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 普济**（界华佗）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **回复 · 普济**（界华佗）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 华佗（huatuo）

- 定位：回复
- 体力/性别/势力：3 / male / qun
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：急救（`huatuo_jijiu`）、青囊（`huatuo_qingnang`）

### 界华佗（huatuo_jie）

- 定位：回复
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：界（基武将：华佗（huatuo））
- 技能：急救（`huatuo_jijiu`）、青囊（`huatuo_jie_qingnang`）、普济（`huatuo_jie_puji`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huatuo
```
