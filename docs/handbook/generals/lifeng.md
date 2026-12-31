---
schema: 3
id: lifeng
name: 李丰
status: auto-draft
sourceHash: 8dc73fef04a4294ad84a25f5e1f9074616a5c3785e4fc1962f4487b9046e4a0b
guideCovers: ["补牌分配·输粮"]
---

# 李丰（lifeng）

## 形态详情

- 技能组：李丰（lifeng）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：6（长文本技能：输粮）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`8dc73fef04a4`

- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：屯储（`lifeng_tunchu`）、输粮（`lifeng_shuliang`）
- 审校状态：auto-draft

## 技能组与差异

### 屯储（lifeng_tunchu）

- 李丰（lifeng） · `lifeng_tunchu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：出牌阶段结束时，你可以将若干张手牌置于你的武将牌上，称为“粮”。
  - 引用：实现 9 处（`src/engine/game-actions/skill-hooks.ts`×4、`src/engine/game-actions/responses/card-advantage.ts`×3、`src/engine/activation-preselect.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-spec-optional-45.ts`×4、`checks/engine/_checks-brawl-offense-36.ts`×3、`checks/engine/_checks-brawl-offense-42.ts`×2）；登记：否
- 文本一致性：一致

### 输粮（lifeng_shuliang）

- 李丰（lifeng） · `lifeng_shuliang`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：一名其他角色的摸牌阶段开始时，若你有“粮”，你可以令其改为获得X张“粮”（X为你的体力值且至多为5，不足则全获得）。一名角色的结束阶段，若该角色的手牌数小于体力值，你可以移去一张“粮”，令其摸两张牌。
  - 引用：实现 5 处（`src/engine/game-actions/skill-hooks.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-offense-36.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [李丰技能介绍与屯储输粮用法（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-detail-94.html)
- [2] [三国杀武将技能评析：李丰输粮节奏（站点：哔哩哔哩专栏）](https://m.bilibili.com/opus/947166591138660373?bsource=toutiao_bilibilih5)

### 屯储

- 屯储在出牌阶段结束时把手牌置于武将牌上称为“粮”；本回合用不出去的杀、装备优先存粮，桃、闪等防御牌留在手里。（来源：[1]）

### 输粮

- 输粮在一名其他角色摸牌阶段开始时，若有粮可令其改为获得 X 张粮（X 为你的体力值且至多 5，粮不足则全给）；优先补给缺手牌、准备爆发的队友。（来源：[1]）
- 输粮另一时机：一名角色结束阶段手牌数小于体力值时，移去一张粮令其摸两张；优先补给残血、低手牌队友，不要把粮集中给一人，尽量让多名队友摸到牌。（来源：[1]）

### 其他要点

- 自己留防御：存粮前先留好闪桃；粮在武将牌上不算手牌，回合外不要把手牌打空。（来源：[1]）
- 结束阶段手牌小于体力值的角色最适合移粮摸牌；粮是稀缺资源，残局优先保队友血线与手牌，而不是全部囤积在自己身上。（来源：[2]）
- 粮存多了会卡住自身出杀节奏，按回合用量存粮，够用即可，不要把所有手牌都压成粮。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（李丰）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 屯储**（李丰）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 输粮**（李丰）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lifeng
```
