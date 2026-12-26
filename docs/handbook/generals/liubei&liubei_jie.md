---
schema: 3
id: liubei
name: 刘备 / 界刘备
status: auto-draft
sourceHash: 90e5b91c6b2ee1e45f3c120a27e667d0f906ab609efa85dcb886de569ae6b0a4
---

# 刘备 / 界刘备（liubei）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：刘备（liubei）、界刘备（liubei_jie）
- 定位：辅助 / 主动补牌
- 合并形态数：2
- 审校优先级：13（无 AI 引用：激将；主公技模式差异；变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`90e5b91c6b2e`
- 同族其他技能组（技能组不同，不合并）：[神刘备（liubei_shen）](../generals/liubei_shen.md)、[SP刘备（liubei_sp）](../generals/liubei_sp.md)、[闪刘备（liubei_shan）](../generals/liubei_shan.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/liubei.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 刘备（liubei） | 4 / male / shu | `classic2013` | 辅助 / 主动补牌 | 仁德、激将 | auto-draft |
| 界刘备（liubei_jie） | 4 / male / shu | `balance`、`balance_ext`、`brawl` | 辅助 / 主动补牌 | 仁德、激将 | auto-draft |

## 技能组与差异

### 仁德（liubei_rende）

- 界刘备（liubei_jie） · `liubei_jie_rende`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以交给一名其他角色若干张手牌，然后若你此次给出了本阶段的第二张“仁德”牌，你可以视为使用一张基本牌
  - 引用：实现 13 处（`src/engine/general-meta.ts`×3、`src/engine/game-actions/respond-batch.ts`×2、`src/engine/game-actions/skill-use.ts`×2 等 7 个文件）；AI 8 处（`src/engine/local-ai-play.ts`×4、`src/engine/ai-damage.ts`×2、`src/engine/ai-skill-option.ts`×1 等 4 个文件）；检查 14 处（`checks/engine/_checks-skills-2.ts`×6、`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-brawl-state.ts`×1 等 8 个文件）；登记：否
- 刘备（liubei） · `liubei_rende`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可将若干张手牌给予其他角色。每通过此技能给出第二张牌时，回复1点体力。
  - 引用：实现 7 处（`src/engine/general-meta.ts`×3、`src/engine/game-actions/respond-batch.ts`×1、`src/engine/game-actions/skill-use.ts`×1 等 5 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×2、`src/engine/ai-damage.ts`×1、`src/engine/ai-skill-option.ts`×1 等 4 个文件）；检查 6 处（`checks/engine/_checks-engine-rules.ts`×1、`checks/engine/_checks-skills-2.ts`×1、`checks/engine/_checks-zero-assert.ts`×1 等 6 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 激将（liubei_jijiang）

- 界刘备（liubei_jie） · `liubei_jie_jijiang`（被动技（passive）；回合结束时（on_turn_end）；主公技）
  - 权威描述：主公技，回合结束时，若你本回合未使用过【杀】，你可以选择一名其他蜀势力角色，其可以使用一张【杀】。
  - 引用：实现 9 处（`src/engine/game-actions/lord-skills.ts`×3、`src/engine/game-actions/zhugeguo-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-brawl-state.ts`×6、`checks/engine/_skill-confirm-policy.ts`×3、`checks/engine/_checks-skills-2.ts`×1 等 4 个文件）；登记：否
- 刘备（liubei） · `liubei_jijiang`（被动技（passive）；回合结束时（on_turn_end）；主公技）
  - 权威描述：主公技，回合结束时，若你本回合未使用过【杀】，你可以选择一名其他蜀势力角色，其可以使用一张【杀】。
  - 引用：实现 6 处（`src/engine/game-actions/lord-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/lord-more-skills.ts`×1 等 5 个文件）；AI 0 处（无）；检查 7 处（`checks/engine/_checks-brawl-state.ts`×4、`checks/engine/_skill-confirm-policy.ts`×3）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 仁德给牌：把牌集中给最能把牌转化成收益的核心（张飞、黄月英、孙尚香、华佗等），不要平均撒牌；给完后自己至少保留闪/桃/无懈等防御牌。
- 界刘备：每名角色每阶段只能给一次，出手前一次想清楚给谁哪些牌，避免先给一张再想补牌时已不能给同一人；把第二张仁德牌留给关键时点（回复体力或视为使用杀/酒等基本牌）。
- 标刘备：凑满2张触发回复体力，血线不安全时优先凑2张给核心并回血；满血且无回复需求时再考虑牌效最大化。
- 激将：有蜀势力队友时，需要用杀或响应南蛮入侵/决斗时优先发动激将，省下自己的杀；可先把杀给蜀将再激将形成联动；无主公位模式按无此技能处理。
- 激将倾向进攻与防守两端：回合外可用蜀将的杀响应南蛮/决斗，回合内缺杀时也能让蜀将代出。

来源：[三国杀刘备使用攻略（3DM手游）](https://shouyou.3dmgame.com/gl/50751.html)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（刘备、界刘备）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 仁德**（刘备、界刘备）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **回复 · 仁德**（刘备）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 激将**（刘备、界刘备）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **模式 · 激将**（刘备、界刘备）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。
- **结算 · 仁德**（界刘备）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 刘备（liubei）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：4 / male / shu
- 将池：`classic2013`
- 变体关系：无
- 技能：仁德（`liubei_rende`）、激将（`liubei_jijiang`）

### 界刘备（liubei_jie）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：4 / male / shu
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：界（基武将：刘备（liubei））
- 技能：仁德（`liubei_jie_rende`）、激将（`liubei_jie_jijiang`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liubei
```
