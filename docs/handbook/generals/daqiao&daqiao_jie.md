---
schema: 3
id: daqiao
name: 大乔 / 界大乔
status: auto-draft
sourceHash: 8b0f1aaeb0d359083f81e763575f753cfb4b577daa7d037bb62e30c8d1dce8fd
---

# 大乔 / 界大乔（daqiao）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：大乔（daqiao）、界大乔（daqiao_jie）
- 定位：控制 / 限制出牌
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`8b0f1aaeb0d3`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/daqiao.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 大乔（daqiao） | 3 / female / wu | `classic2013` | 控制 / 限制出牌 | 国色、流离 | auto-draft |
| 界大乔（daqiao_jie） | 3 / female / wu | `balance`、`balance_ext`、`brawl` | 控制 / 限制出牌 | 国色、流离 | auto-draft |

## 技能组与差异

### 国色（daqiao_guose）

- 大乔（daqiao） · `daqiao_guose`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可将一张♦牌当【乐不思蜀】使用。
  - 引用：实现 6 处（`src/engine/game-actions/skill-use.ts`×3、`src/engine/hand-tendency.ts`×1、`src/engine/skill-max-uses.ts`×1 等 4 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×2）；检查 1 处（`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界大乔（daqiao_jie） · `daqiao_jie_guose`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段每项限一次，你可以：1.将一张♦牌当【乐不思蜀】使用，然后摸一张牌；2.弃置一张♦牌，并弃置场上的一张【乐不思蜀】，然后摸一张牌。
  - 引用：实现 12 处（`src/engine/game-actions/skill-use.ts`×8、`src/engine/skill-state.ts`×2、`src/engine/hand-tendency.ts`×1 等 4 个文件）；AI 11 处（`src/engine/local-ai-play.ts`×8、`src/engine/local-ai.ts`×3）；检查 6 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_variant-text-data.ts`×2）；登记：否
- 文本一致性：存在 2 种不同描述

### 流离（daqiao_liuli）

- 界大乔（daqiao_jie） · `daqiao_jie_liuli`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为其他角色使用【杀】的目标时，你可以弃置一张牌，将此【杀】转移给你攻击范围内的另一名其他角色。
  - 引用：实现 9 处（`src/engine/game-actions/card-play.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-ai.ts`×2、`checks/engine/_checks-skills-2.ts`×2、`checks/engine/_variant-text-data.ts`×2 等 4 个文件）；登记：否
- 大乔（daqiao） · `daqiao_liuli`（被动技（passive）；on_used_as_target）
  - 权威描述：你成为【杀】的目标时，可弃置一张牌，将此【杀】转移给你攻击范围内的另一名角色。
  - 引用：实现 9 处（`src/engine/game-actions/card-play.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-ai.ts`×2、`checks/engine/_checks-skills-2.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 国色：方块牌可当乐不思蜀，优先乐敌方核心/即将行动的输出将，不要乐已经贴了乐或即将行动但收益低的目标；关键方块闪/桃是否当乐要看能否限制对方关键回合。
- 界大乔：出牌阶段每项限一次——方块当乐后摸1，或弃方块拆场上的一张乐后摸1；自己/队友被乐时可先用第二项拆乐再摸1，也可给敌方贴乐再摸1，尽量两项都打满。
- 流离：成为杀目标时弃1牌把杀转给攻击范围内另一名角色；优先转给敌方核心/卖血队友（郭嘉、曹操）或让队友接刀触发技能；不要转给残血队友/自己人被迫吃伤害。
- 流离代价：只能弃1张牌（手牌或装备），没有牌时不能发动；保留至少1张可弃牌防关键杀，别为了输出把牌打光。
- 3血脆弱：回合外留闪/桃和至少1张流离牌；国色贴乐后注意下回合收乐，不要被对手先解。
- 界大乔国色摸牌后手牌更充足，可以更积极贴乐+拆乐；流离转杀优先找有仁王盾/藤甲/卖血技能的队友。
- 不要对已有乐的目标重复国色；优先乐没有无懈/解控的核心。

来源：[大乔使用技巧（三国杀官方社区）](https://club.sanguosha.com/thread-14553-1-1.html)、[界大乔技能解析（91游戏）](https://www.91.com/gonglue/detail/307912.html)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（大乔、界大乔）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 国色**（大乔）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 流离**（大乔、界大乔）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 流离**（大乔、界大乔）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 流离**（大乔、界大乔）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 国色**（界大乔）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 国色**（界大乔）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 国色**（界大乔）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 大乔（daqiao）

- 定位：控制 / 限制出牌
- 体力/性别/势力：3 / female / wu
- 将池：`classic2013`
- 变体关系：无
- 技能：国色（`daqiao_guose`）、流离（`daqiao_liuli`）

### 界大乔（daqiao_jie）

- 定位：控制 / 限制出牌
- 体力/性别/势力：3 / female / wu
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：界（基武将：大乔（daqiao））
- 技能：国色（`daqiao_jie_guose`）、流离（`daqiao_jie_liuli`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=daqiao
```
