---
schema: 3
id: huangfusong
name: 皇甫嵩
status: auto-draft
sourceHash: 9915ed0b0951a2212a1c369a860ca0435bd9c36fb31b479fc6e24f97f9964f1a
---

# 皇甫嵩（huangfusong）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：皇甫嵩（huangfusong）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`9915ed0b0951`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/huangfusong.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 皇甫嵩（huangfusong） | 4 / male / qun | `brawl` | 直伤 / 技能直伤 | 焰靖、奋钺 | auto-draft |

## 技能组与差异

### 焰靖（huangfusong_yanjing）

- 皇甫嵩（huangfusong） · `huangfusong_yanjing`（主动技（active）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以指定一名其他角色，对其造成1点火焰伤害，然后跳过本回合下X个阶段，跳过其下回合第X个阶段（X为其体力值）。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/generals-shared.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-ai-legality.ts`×2、`checks/engine/_checks-generals-shared.ts`×1）；登记：否
- 文本一致性：一致

### 奋钺（huangfusong_fenyue）

- 皇甫嵩（huangfusong） · `huangfusong_fenyue`（主动技（active）；回合结束时（on_turn_end））
  - 权威描述：转换技，每回合结束时，若本回合你受到过伤害，或有角色受到过属性伤害，你可以：阳：摸两张牌；阴：使用一张牌。
  - 引用：实现 4 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/conversion-skill.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-ai-legality.ts`×1、`checks/engine/_checks-generals-shared.ts`×1）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 焰靖发动时机：准备阶段指定一名其他角色，造成1点火焰伤害后跳过本回合下X个阶段、跳过其下回合第X个阶段（X为其体力值）；目标体力越低代价越小，1血目标只跳判定阶段最赚，2血跳判定+摸牌，3血及以上会跳出牌阶段，不划算。
- 焰靖代价：对高体力目标发动等于自己翻面式跳过阶段，没有合适目标就蛰伏，靠奋钺补牌；手牌远多于体力时不要对3血目标开，避免直接进弃牌阶段。
- 奋钺安全线：触发条件是本回合你受到过伤害，或有角色受到过属性伤害；阴状态需要使用一张牌，手里留好杀或可使用的牌，别卡在阴状态空转。
- 奋钺发动时机：回合结束时按阴阳交替结算，阳摸两张牌、阴使用一张牌；自己回合内用属性杀、火攻也能触发条件，不必依赖队友给伤害。
- 留牌：前期先上长武器、留实体杀和属性伤害牌；焰靖跳出牌阶段后输出受限，距离和杀要提前备齐。
- 焰靖参照夏侯渊神速：残局直伤效果不错，但对体力值较高的角色代价太大，几乎必定跳过摸牌/出牌阶段；第一回合先上武器、留够杀，不必急于开焰靖。
- 奋钺是持续过牌主技能：阳摸二、阴出牌交替，转换越快收益越高；场上属性伤害多时要留够可使用的牌，阴状态没牌可用就会断档。
- 闪电、朱雀羽扇、五行鹤翎扇、张角雷击等无来源属性伤害同样能触发奋钺条件；他人回合的属性伤害也计入本回合。

来源：[皇甫嵩武将玩法和攻略解析（站点：三国杀官方社区）](https://club.sanguosha.com/thread-2352326-1-1.html)、[《三国杀OL互通版》皇甫嵩技能浅析（站点：高手游）](https://www.gaoshouyou.com/zhuanqu/948372.html)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（皇甫嵩）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 焰靖**（皇甫嵩）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 奋钺**（皇甫嵩）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 奋钺**（皇甫嵩）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 皇甫嵩（huangfusong）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 副标签：控制/限制出牌
- 技能：焰靖（`huangfusong_yanjing`）、奋钺（`huangfusong_fenyue`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huangfusong
```
