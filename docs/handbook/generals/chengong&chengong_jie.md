---
schema: 3
id: chengong
name: 陈宫 / 界陈宫
status: auto-draft
sourceHash: 6a8d069f3fe152cab8f2cacfec042eab84677107d086f6c2ad29371b4f62f35a
---

# 陈宫 / 界陈宫（chengong）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：陈宫（chengong）、界陈宫（chengong_jie）
- 定位：辅助 / 特殊辅助
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：12 条操作逻辑
- 本文件源哈希：`6a8d069f3fe1`
- 同族其他技能组（技能组不同，不合并）：[SP陈宫（chengong_sp）](../generals/chengong_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/chengong.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 陈宫（chengong） | 3 / male / qun | `balance`、`balance_ext` | 辅助 / 特殊辅助 | 明策、智迟 | auto-draft |
| 界陈宫（chengong_jie） | 3 / male / qun | `brawl` | 辅助 / 特殊辅助 | 明策、智迟 | auto-draft |

## 技能组与差异

### 明策（chengong_mingce）

- 界陈宫（chengong_jie） · `chengong_jie_mingce`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以交给一名其他角色一张装备牌或【杀】，并选择另一名角色，令其选择一项：1.视为对你选择的角色使用一张【杀】，若此【杀】造成过伤害，你与其各摸一张牌；2.令你与其各摸一张牌。
  - 引用：实现 9 处（`src/engine/game-actions/skill-use.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 5 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 12 处（`checks/engine/_checks-skills-20.ts`×5、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-1.ts`×2 等 5 个文件）；登记：否
- 陈宫（chengong） · `chengong_mingce`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可将一张装备牌或【杀】交给一名其他角色，然后其选择：视为对其攻击范围内由你指定的一名角色使用一张【杀】；或摸一张牌。
  - 引用：实现 9 处（`src/engine/game-actions/skill-use.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 5 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-1.ts`×2、`checks/engine/_checks-skills-20.ts`×2 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 智迟（chengong_zhichi）

- 界陈宫（chengong_jie） · `chengong_jie_zhichi`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，当你于回合外受到伤害后，本回合【杀】和普通锦囊牌对你无效。
  - 引用：实现 5 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×2、`src/engine/game-actions/chengong-skills.ts`×1、`src/engine/game-actions/skill-core.ts`×1 等 4 个文件）；AI 3 处（`src/engine/ai-forecast.ts`×2、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-core.ts`×1）；登记：否
- 陈宫（chengong） · `chengong_zhichi`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，你于回合外受到伤害后，本回合【杀】和普通锦囊牌对你无效。
  - 引用：实现 4 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×1、`src/engine/game-actions/chengong-skills.ts`×1、`src/engine/game-actions/skill-core.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-forecast.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-core.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 陈宫定位是特殊辅助：核心循环是出牌阶段用明策喂牌、借队友输出，回合外靠智迟吃一次伤害后获得本回合免杀、免普通锦囊的防御。
- 界陈宫明策出杀不再受攻击范围限制，且无论队友选出杀还是摸牌，界陈宫都能跟着摸牌；配合强命、多杀菜刀队友收益最高。
- 标陈宫明策的出杀目标必须在队友攻击范围内，队友够不到时只能走摸牌选项；界陈宫去掉距离限制，选队友和选目标的判断要按形态分开。
- 标陈宫摸牌选项只有队友摸1张；界陈宫摸牌选项双方各摸1张，出杀命中后双方再各摸1张，给牌收益按形态分别计算。
- 明策优先把装备或杀交给输出核心队友，而不是牌多的队友；自己手里至少留一张防御牌再给牌。
- 给牌素材优先用多余装备和废杀；关键武器、防具不要为了明策送掉。
- 明策转化的只能是交给队友的装备牌或【杀】，不能把锦囊、基本牌拿去明策；手里的杀先判断是留着自保还是交给队友打输出。
- 智迟在回合外受伤后才触发，本回合杀和普通锦囊对你无效；预判敌方酒杀或爆发时，可提前承接一次可控伤害触发智迟，避免被连环爆发打死。
- 智迟只挡回合内触发当回合，回合内和下回合不生效；不要因为有智迟就在自己回合掉以轻心。
- 3血脆皮，智迟触发前最脆弱，站位和留牌要优先防首轮集火。
- 突破后明策第一项出杀为无距离限制的虚拟杀，第二项双方各过一张；选辅助搭档时优先选能稳定命中、多刀的武将。
- 明策给出的装备和杀是唯一素材，给牌前先确认队友位置和攻击范围是否够得到目标。

来源：[界陈宫攻略：曹老板的谋士（站点：三国杀官方社区）](https://club.sanguosha.com/thread-1319492-1-5.html)、[有智而迟的谋士——界陈宫简评（站点：小米游戏中心）](https://game.xiaomi.com/viewpoint/1624366642_1748920150947_13)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（陈宫、界陈宫）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 明策**（陈宫、界陈宫）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 明策**（陈宫、界陈宫）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 明策**（陈宫、界陈宫）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 明策**（陈宫）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **机制 · 智迟**（陈宫、界陈宫）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **边界 · 智迟**（陈宫、界陈宫）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 陈宫（chengong）

- 定位：辅助 / 特殊辅助
- 体力/性别/势力：3 / male / qun
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：明策（`chengong_mingce`）、智迟（`chengong_zhichi`）

### 界陈宫（chengong_jie）

- 定位：辅助 / 特殊辅助
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：界（基武将：陈宫（chengong））
- 技能：明策（`chengong_jie_mingce`）、智迟（`chengong_jie_zhichi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chengong
```
