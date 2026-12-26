---
schema: 3
id: fuhuanghou_jie
name: 界伏皇后
status: auto-draft
sourceHash: 177464149a0198ad7abcd3ca9f81bdfd71038762b54d249d920d692da8f27c03
---

# 界伏皇后（fuhuanghou_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界伏皇后（fuhuanghou_jie）
- 定位：控制 / 限制出牌
- 合并形态数：1
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`177464149a01`
- 同族其他技能组（技能组不同，不合并）：[SP伏皇后（fuhuanghou_sp）](../generals/fuhuanghou_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/fuhuanghou_jie.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界伏皇后（fuhuanghou_jie） | 3 / female / qun | `brawl` | 控制 / 限制出牌 | 惴恐、求援 | auto-draft |

## 技能组与差异

### 惴恐（fuhuanghou_zhuikong）

- 界伏皇后（fuhuanghou_jie） · `fuhuanghou_zhuikong`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：其他角色的回合开始时，若你已受伤，你可以与其拼点。若你赢，则其本回合使用牌只能指定自己为目标；否则你获得其拼点的牌且其视为对你使用一张【杀】。
  - 引用：实现 8 处（`src/engine/game-actions/options.ts`×2、`src/engine/turn-start-phase.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-otherwise.ts`×2、`checks/engine/_checks-spec-optional-43.ts`×2、`checks/engine/_checks-zero-assert.ts`×2）；登记：否
- 文本一致性：一致

### 求援（fuhuanghou_xuanqiu）

- 界伏皇后（fuhuanghou_jie） · `fuhuanghou_xuanqiu`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为其他角色使用伤害牌的目标时，你可以选择另一名其他角色（若此牌为锦囊牌，则改为另一名不为目标的其他角色），除非其交给你一张与此牌类别相同且牌名不同的牌，否则其也成为此牌的目标。
  - 引用：实现 4 处（`src/engine/game-actions/respond-target-pick.ts`×2、`src/engine/game-actions/skill-hooks.ts`×2）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_checks-ai-b.ts`×1）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 惴恐在你已受伤后，于其他角色回合开始时与其拼点；拼点赢则该角色本回合使用牌只能指定自己为目标，拼输则你获得其拼点牌，且其视为对你使用一张杀。
- 惴恐转化优先级：手里留大点牌用于拼点，小点、无用牌不要拿去拼；拼输拿到的牌可留作求援素材。低血线拼输会被视为吃一张杀，慎开。
- 求援：成为其他角色伤害牌的目标时，另选一名其他角色分担；若此牌为锦囊牌，改为另选一名不在该牌目标中的其他角色。
- 求援被求助者须交一张与该牌类别相同且牌名不同的牌才能脱身，否则其也成为此牌目标；优先把求援甩给手牌多、握有同类别废牌的敌人。
- 队友被求援时，若手里有同类别废牌可交出避免成为额外目标；自己被求援时先判断对方手牌，不要把关键牌交出去。
- 惴恐要求目标角色至少有手牌才可发起拼点；己方核心手牌被拆空时，惴恐难以限制对方，先保手牌再拼点。
- 求援时机在成为杀目标之后，流离等改目标类技能不能顶替；被求助者可能通过多次指定目标成为多次目标，结算时留意伤害点数加成。

来源：[凰姿铿锵——界伏皇后技能解析（站点：三国杀官方社区）](https://club.sanguosha.com/young/thread-1447421-1-1.html)、[界伏皇后拼点与求援使用技巧（站点：小米游戏中心）](https://game.xiaomi.com/viewpoint/1624366642_1757914413719_13)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界伏皇后）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 惴恐**（界伏皇后）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 惴恐**（界伏皇后）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 求援**（界伏皇后）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 界伏皇后（fuhuanghou_jie）

- 定位：控制 / 限制出牌
- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：惴恐（`fuhuanghou_zhuikong`）、求援（`fuhuanghou_xuanqiu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=fuhuanghou_jie
```
