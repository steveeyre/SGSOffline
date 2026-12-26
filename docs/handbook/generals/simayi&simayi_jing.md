---
schema: 3
id: simayi
name: 司马懿 / 司马懿-竞
status: auto-draft
sourceHash: 75196713aaaf6df72b714584301696c799057706317531fb06ca858c200b52fd
---

# 司马懿 / 司马懿-竞（simayi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：司马懿（simayi）、司马懿-竞（simayi_jing）
- 定位：辅助 / 受伤补牌；控制 / 控制判定
- 合并形态数：2
- 审校优先级：13（变体（竞））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`75196713aaaf`
- 同族其他技能组（技能组不同，不合并）：[神司马懿（simayi_shen）](../generals/simayi_shen.md)、[闪司马懿（simayi_shan）](../generals/simayi_shan.md)、[SP司马懿（simayi_sp）](../generals/simayi_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/simayi.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 司马懿（simayi） | 3 / male / wei | `classic2013` | 辅助 / 受伤补牌 | 反馈、鬼才 | auto-draft |
| 司马懿-竞（simayi_jing） | 3 / male / wei | `balance`、`balance_ext`、`brawl` | 控制 / 控制判定 | 鬼才、矫诏、藏器 | auto-draft |

## 技能组与差异

### 反馈（simayi_fankui）

- 司马懿（simayi） · `simayi_fankui`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：你受到1点伤害后，可获得伤害来源的一张牌。
  - 引用：实现 7 处（`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/game-actions/simayi-skills.ts`×2 等 4 个文件）；AI 4 处（`src/engine/ai-damage.ts`×2、`src/engine/ai-synergy.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-ai.ts`×5、`checks/engine/_checks-skills-2.ts`×1、`checks/engine/_skill-confirm-policy.ts`×1）；登记：否
- 文本一致性：一致

### 鬼才（simayi_guicai）

- 司马懿（simayi） · `simayi_guicai`（被动技（passive）；判定时（on_judge））
  - 权威描述：一名角色的判定牌生效前，你可打出一张手牌代替之。
  - 引用：实现 8 处（`src/engine/game-actions/simayi-sp-skills.ts`×2、`src/engine/general-meta.ts`×2、`src/engine/turn-judge-phase.ts`×2 等 5 个文件）；AI 3 处（`src/engine/ai-forecast.ts`×1、`src/engine/ai-respond-branches.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-simayi-sp.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 司马懿-竞（simayi_jing） · `simayi_jing_guicai`（被动技（passive）；判定时（on_judge））
  - 权威描述：一名角色的判定牌生效前，你可以打出一张牌代替之。
  - 引用：实现 12 处（`src/engine/turn-judge-phase.ts`×4、`src/engine/game-actions/respond-simple.ts`×3、`src/engine/game-actions/simayi-sp-skills.ts`×2 等 5 个文件）；AI 5 处（`src/engine/ai-respond-branches.ts`×2、`src/engine/local-ai.ts`×2、`src/engine/ai-forecast.ts`×1）；检查 3 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-simayi-sp.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

### 矫诏（simayi_jiaozhao）

- 司马懿-竞（simayi_jing） · `simayi_jing_jiaozhao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以将一张牌当任意基本牌使用。修改一：每轮限一次，你可以将一张牌当任意基本牌或普通锦囊牌使用。修改二：每轮限一次，你可以视为使用一张基本牌或普通锦囊牌。
  - 引用：实现 3 处（`src/engine/game-actions/respond-simple.ts`×1、`src/engine/game-actions/skill-use.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 3 处（`src/engine/local-ai-play.ts`×2、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 藏器（simayi_cangqi）

- 司马懿-竞（simayi_jing） · `simayi_jing_cangqi`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到1点伤害后，你可以获得伤害来源的一张牌，并修改一次“矫诏”。
  - 引用：实现 2 处（`src/engine/game-actions/damage-triggers.ts`×1、`src/engine/game-actions/simayi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 反馈：受伤后优先拿伤害来源的关键装备（连弩、防具、距离武器）或关键手牌；界司马懿每受1点伤害可发动一次，多点伤害能多次偷牌，顺序上先拿最能削弱对手或补强自己的牌。
- 鬼才：只留给关键判定（乐不思蜀、兵粮寸断、闪电、八卦阵等），用废牌或对应花色改到对己方有利；不要为无关判定浪费桃/闪/关键牌。
- 鬼才竞争：同一次判定只能改一次，场上多名改判技能按座位顺序依次响应，最后改判者生效；不要在必被覆盖时交出关键牌。
- 卖血安全线：3血身板不要随意卖到1血；反馈与鬼才都依赖手牌/装备，留足防御牌比贪一次偷牌更重要。
- 矫诏：出牌阶段限一次，优先用低价值牌当当前最缺的基本牌/普通锦囊（杀、闪、桃、无懈、伤害或解场锦囊）；每轮修改后的限次要留给关键回合。
- 藏器：受伤后拿伤害来源一张牌并修改矫诏，优先把矫诏改成当前局面需要的类别，同时用偷来的牌补防御。
- 手里常备红桃牌避免卖血后被乐不思蜀，备黑桃1~10可改闪电判定劈对手，备梅花可改兵粮寸断。

来源：[司马懿使用技巧（抖音百科）](https://m.baike.com/wiki/%E5%8F%B8%E9%A9%AC%E6%87%BF/19997679)、[魏国卖血武将司马懿玩法（搜狐）](https://m.sohu.com/a/393107914_120099884/)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（司马懿）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 反馈**（司马懿）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **时机 · 鬼才**（司马懿、司马懿-竞）：判定前检查改判牌/花色；只为关键判定（乐/兵粮/闪电/八卦等）交牌。
- **结算 · 鬼才**（司马懿、司马懿-竞）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **定位**（司马懿-竞）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 矫诏**（司马懿-竞）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 矫诏**（司马懿-竞）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 矫诏**（司马懿-竞）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 藏器**（司马懿-竞）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 司马懿（simayi）

- 定位：辅助 / 受伤补牌
- 体力/性别/势力：3 / male / wei
- 将池：`classic2013`
- 变体关系：无
- 技能：反馈（`simayi_fankui`）、鬼才（`simayi_guicai`）

### 司马懿-竞（simayi_jing）

- 定位：控制 / 控制判定
- 体力/性别/势力：3 / male / wei
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：竞（基武将：司马懿（simayi））
- 技能：鬼才（`simayi_jing_guicai`）、矫诏（`simayi_jing_jiaozhao`）、藏器（`simayi_jing_cangqi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=simayi
```
