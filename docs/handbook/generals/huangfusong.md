---
schema: 3
id: huangfusong
name: 皇甫嵩
status: auto-draft
sourceHash: 0c2faae4fe4eb7797409b4fe8c85c7aa5747774cd869c5221ebdfeee9c9041f7
guideCovers: ["发动时机·焰靖","卖血安全线·奋钺","发动时机·奋钺"]
---

# 皇甫嵩（huangfusong）

## 形态详情

- 技能组：皇甫嵩（huangfusong）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`0c2faae4fe4e`

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 副标签：控制/限制出牌
- 技能：焰靖（`huangfusong_yanjing`）、奋钺（`huangfusong_fenyue`）
- 审校状态：auto-draft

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

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [皇甫嵩武将玩法和攻略解析（站点：三国杀官方社区）](https://club.sanguosha.com/thread-2352326-1-1.html)
- [2] [《三国杀OL互通版》皇甫嵩技能浅析（站点：高手游）](https://www.gaoshouyou.com/zhuanqu/948372.html)

### 焰靖

- 焰靖发动时机：准备阶段指定一名其他角色，造成1点火焰伤害后跳过本回合下X个阶段、跳过其下回合第X个阶段（X为其体力值）；目标体力越低代价越小，1血目标只跳判定阶段最赚，2血跳判定+摸牌，3血及以上会跳出牌阶段，不划算。（来源：[1]）
- 焰靖代价：对高体力目标发动等于自己翻面式跳过阶段，没有合适目标就蛰伏，靠奋钺补牌；手牌远多于体力时不要对3血目标开，避免直接进弃牌阶段。（来源：[1]）
- **留牌**：前期先上长武器、留实体杀和属性伤害牌；焰靖跳出牌阶段后输出受限，距离和杀要提前备齐。（来源：[1]）
- 焰靖参照夏侯渊神速：残局直伤效果不错，但对体力值较高的角色代价太大，几乎必定跳过摸牌/出牌阶段；第一回合先上武器、留够杀，不必急于开焰靖。（来源：[2]）

### 奋钺

- 奋钺安全线：触发条件是本回合你受到过伤害，或有角色受到过属性伤害；阴状态需要使用一张牌，手里留好杀或可使用的牌，别卡在阴状态空转。（来源：[1]）
- 奋钺发动时机：回合结束时按阴阳交替结算，阳摸两张牌、阴使用一张牌；自己回合内用属性杀、火攻也能触发条件，不必依赖队友给伤害。（来源：[1]）
- 奋钺是持续过牌主技能：阳摸二、阴出牌交替，转换越快收益越高；场上属性伤害多时要留够可使用的牌，阴状态没牌可用就会断档。（来源：[2]）
- 闪电、朱雀羽扇、五行鹤翎扇、张角雷击等无来源属性伤害同样能触发奋钺条件；他人回合的属性伤害也计入本回合。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（皇甫嵩）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 焰靖**（皇甫嵩）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 奋钺**（皇甫嵩）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 奋钺**（皇甫嵩）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huangfusong
```
