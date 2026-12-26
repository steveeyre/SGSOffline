---
schema: 3
id: fazheng_jie
name: 界法正
status: auto-draft
sourceHash: 81460a6db3f172fc08a3f0a6b4caf0f6181ac675867a8791f1d553128005dfee
---

# 界法正（fazheng_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界法正（fazheng_jie）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`81460a6db3f1`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/fazheng_jie.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界法正（fazheng_jie） | 3 / male / shu | `brawl` | 辅助 / 条件补牌 | 恩怨、眩惑 | auto-draft |

## 技能组与差异

### 恩怨（fazheng_enyuan）

- 界法正（fazheng_jie） · `fazheng_jie_enyuan`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：①当你一次性获得一名其他角色的至少两张牌后，你可以令其摸一张牌；②当你受到1点伤害后，你可以令伤害来源选择一项：1.交给你一张手牌，然后若此牌的花色不为♥，你摸一张牌；2.失去1点体力。
  - 引用：实现 7 处（`src/engine/game-actions/fazheng-skills.ts`×2、`src/engine/game-actions/options.ts`×2、`src/engine/game-actions/respond.ts`×2 等 4 个文件）；AI 4 处（`src/engine/ai-damage.ts`×2、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-skills-4b.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 眩惑（fazheng_jie_xuanhuo）

- 界法正（fazheng_jie） · `fazheng_jie_xuanhuo`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段结束时，你可以将两张手牌交给一名其他角色，并选择另一名其他角色，然后令该角色选择一项：1.视为对你选择的角色使用一张任意类型的【杀】或【决斗】；2.将所有手牌交给你。
  - 引用：实现 10 处（`src/engine/game-actions/skill-asks.ts`×2、`src/engine/game-actions/skill-response.ts`×2、`src/engine/turn-phase-flow.ts`×2 等 7 个文件）；AI 3 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-skills-4b.ts`×4、`checks/engine/_checks-spec-optional-13.ts`×2、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 眩惑在摸牌阶段结束时发动：先把两张手牌交给一名角色A，再另选一名角色B；队友有杀/决斗时，引导A对B出杀或决斗打配合集火。
- A选“将所有手牌交给你”时，优先眩惑无杀、手牌差的敌方角色，直接拿其全部手牌；别把队友残血的闪、菜刀的杀拿走。
- 恩怨①：一次性从一名其他角色获得至少两张牌后，可令其摸一张牌，维持与该角色之间的牌差循环。
- 眩惑交出的两张优先用废牌、多余装备；自己至少留一张红桃防御牌，关键锦囊不交出。
- 恩怨②：受到1点伤害后，令伤害来源选择——交一张手牌给你（此牌花色不为♥你再摸一张），或失去1点体力；三血身板不要主动卖血换牌，残血时留桃/闪保命。
- 对方交出红桃牌时你不摸牌，交非红桃你赚一牌差；被集火时恩怨只是威慑，不能当正式防御技。
- 眩惑转化优先级：手里红桃桃、闪、无懈优先保留；黑色废杀、多余装备、用不上的锦囊作为交出的两张素材。
- A、B必须为不同角色；眩惑前确认A能否对B出杀，避免A被迫交全部手牌而B不是你想压的目标。

来源：[界法正武将攻略（站点：九游）](https://www.9game.cn/sgs/11223280.html)、[法正技能规则解析（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E6%B3%95%E6%AD%A3)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界法正）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 恩怨**（界法正）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 恩怨**（界法正）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **留牌 · 恩怨**（界法正）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 眩惑**（界法正）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **结算 · 眩惑**（界法正）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界法正（fazheng_jie）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：恩怨（`fazheng_jie_enyuan`）、眩惑（`fazheng_jie_xuanhuo`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=fazheng_jie
```
