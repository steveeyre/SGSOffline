---
schema: 3
id: jushou
name: 沮授 / 界沮授
status: auto-draft
sourceHash: e0800dcf8a03e2765e97abe03aa2ed82dde237e2adf570200a1abc3f5da8badc
---

# 沮授 / 界沮授（jushou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：沮授（jushou）、界沮授（jushou_jie）
- 定位：牌差 / 多摸牌
- 合并形态数：2
- 审校优先级：11（变体（界）；长文本技能：渐营）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`e0800dcf8a03`
- 同族其他技能组（技能组不同，不合并）：[谋沮授（jushou_mou）](../generals/jushou_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/jushou.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 沮授（jushou） | 3 / male / qun | `balance_ext` | 牌差 / 多摸牌 | 渐营、矢北 | auto-draft |
| 界沮授（jushou_jie） | 3 / male / qun | `brawl` | 牌差 / 多摸牌 | 渐营、矢北 | auto-draft |

## 技能组与差异

### 渐营（jushou_jianying）

- 沮授（jushou） · `jushou_jianying`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你于出牌阶段内使用与此阶段上一张使用的牌花色或点数相同的牌时，你可以摸一张牌。
  - 引用：实现 5 处（`src/engine/game-actions/skill-core.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-spec-optional-11.ts`×2、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界沮授（jushou_jie） · `jushou_jie_jianying`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：①当你于你的出牌阶段内使用牌时，若此牌与你本阶段使用的上一张牌点数或花色相同，你可以摸一张牌；②出牌阶段限一次，你可以将一张牌当任意一张基本牌使用（若你本阶段使用的上一张牌有花色，此牌花色视为与上一张牌花色相同）。
  - 引用：实现 9 处（`src/engine/game-actions/skill-core.ts`×3、`src/engine/game-actions/skill-use.ts`×2、`src/engine/hand-tendency.ts`×2 等 5 个文件）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 16 处（`checks/engine/_checks-skills-24.ts`×6、`checks/engine/_checks-core.ts`×4、`checks/engine/_checks-phase-limit-95.ts`×2 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 矢北（jushou_shibei）

- 界沮授（jushou_jie） · `jushou_jie_shibei`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，当你受到伤害后，若此次伤害是你本回合受到的第一次伤害，则你回复1点体力，否则你失去1点体力。
  - 引用：实现 3 处（`src/engine/game-actions/jushou-skills.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 3 处（`src/engine/ai-damage.ts`×2、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-core.ts`×1、`checks/engine/_checks-skills-1.ts`×1）；登记：否
- 沮授（jushou） · `jushou_shibei`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，当你受到伤害后：若此伤害是你本回合第一次受到的伤害，你回复1点体力；否则你失去1点体力。
  - 引用：实现 2 处（`src/engine/game-actions/jushou-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-core.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 形态差异：标沮授渐营只在出牌阶段内与上一张牌同花色或同点数才摸牌；界沮授出牌阶段使用牌即可触发渐营，且多一个出牌阶段限一次的把牌当任意基本牌使用（花色视同上一张牌）的转化。
- 形态差异：矢北标/界一致——本回合第一次受伤回1点体力，之后每次受伤失1点体力。
- 渐营牌序：规划手里同花色、同点数的牌依次打出；优先衔接点数覆盖面广的牌（如3点锦囊多、易配对），有连弩时屯同花色杀打连续输出。
- 转化优先级：界沮授的基本牌转化出牌阶段限一次，关键回血/救急时再用；转化牌先看渐营花色是否衔接，别为了转化打断过牌链条。
- 渐营补牌：摸到的牌优先留闪、桃、无懈；手牌基数越大渐营期望越高，补牌辅助与沮授相性好。
- 矢北安全线：第一下受伤回血不亏，从第二下开始每血都是真掉；面对多伤将和高嘲讽目标不要硬吃第二刀，也可配合友方卖血将白嫖第一次回血。
- 渐营靠出牌链条过牌，出牌前先把手牌按花色/点数排好顺序；断链的手牌留在回合外当防御，不要为了凑渐营把闪桃打出去。
- 矢北是回合内越卖血越亏：第一刀回血后，后续必须靠队友保血或手牌防御，别把自己当成能反复卖血的卖血将。

来源：[沮授界沮授攻略：渐营过牌与矢北卖血（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&ordertype=2&tid=1418961)、[沮授武将攻略（站点：三国杀移动版官网）](https://www.sanguosha.cn/index.php/pc/guide-info-160.html)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（沮授、界沮授）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 渐营**（沮授、界沮授）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 渐营**（沮授、界沮授）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **留牌 · 渐营**（沮授、界沮授）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **机制 · 矢北**（沮授、界沮授）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 矢北**（沮授、界沮授）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **回复 · 矢北**（沮授、界沮授）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **次数 · 渐营**（界沮授）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 渐营**（界沮授）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 沮授（jushou）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / qun
- 将池：`balance_ext`
- 变体关系：无
- 技能：渐营（`jushou_jianying`）、矢北（`jushou_shibei`）

### 界沮授（jushou_jie）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：界（基武将：沮授（jushou））
- 技能：渐营（`jushou_jie_jianying`）、矢北（`jushou_jie_shibei`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=jushou
```
