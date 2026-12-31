---
schema: 3
id: zumao
name: 祖茂
status: auto-draft
sourceHash: 4a5c4b1ad5dc7170c644a914b18cad57787cad4883ad61b722505997f457020f
guideCovers: ["补牌分配·引兵"]
---

# 祖茂（zumao）

## 形态详情

- 技能组：祖茂（zumao）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`4a5c4b1ad5dc`

- 体力/性别/势力：4 / male / wu
- 将池：`balance_ext`、`brawl`
- 变体关系：无
- 副标签：额外摸牌
- 技能：引兵（`zumao_yinbing`）、绝地（`zumao_juedi`）
- 审校状态：auto-draft

## 技能组与差异

### 引兵（zumao_yinbing）

- 祖茂（zumao） · `zumao_yinbing`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：出牌阶段结束时，你可以将若干张非基本牌置于你的武将牌上；当你受到【杀】或【决斗】造成的伤害后，你移去一张“引兵”牌，然后摸一张牌。
  - 引用：实现 14 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/turn-discard-phase.ts`×3、`src/engine/activation-preselect.ts`×1 等 9 个文件）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 13 处（`checks/engine/_checks-skills-2.ts`×5、`checks/repo/_selectors-check.ts`×4、`checks/engine/_checks-spec-optional-20.ts`×2 等 5 个文件）；登记：否
- 文本一致性：一致

### 绝地（zumao_juedi）

- 祖茂（zumao） · `zumao_juedi`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，若你的武将牌上有“引兵”牌，你可以选择一项：1.移去所有“引兵”牌，将手牌摸至体力上限；2.令一名角色获得所有“引兵”牌，然后其回复1点体力并摸等量的牌。
  - 引用：实现 3 处（`src/engine/turn-start-phase.ts`×2、`src/engine/game-actions/options.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-2.ts`×3、`checks/engine/_legal-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 2 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [老神的逆袭——祖茂攻略（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/guide-info-69.html)
- [2] [三国杀一将成名·祖茂引兵绝地新旧版说明（站点：360游戏中心）](https://sanguosha.game.360.cn/211282862/211290420/211384528.html)
- [3] [三国杀SP祖茂怎么用_SP祖茂使用攻略（站点：3DM手游）](https://shouyou.3dmgame.com/gl/52470.html)

### 引兵

- **补牌分配**：引兵在结束阶段、弃牌之后进行，要根据情况留引兵牌；可以把身上的装备拿来引兵，尽量保留防具和防御马，敌方卡距离时别光顾着引兵丢掉宝贵的刀。（来源：[1]）
- 受到杀或决斗伤害后必须移去一张引兵牌（一次多点伤害如酒杀只移一张，铁锁传导也算），移去的牌由自己选择，优先移去闪电之类的废牌保留好牌。（来源：[1]）
- 引兵结束阶段可将任意张非基本牌置于武将牌上；受到杀或决斗伤害后移去一张引兵牌。（来源：[2]）
- 常见误区：引兵并非越多越好。引兵时机在回合结束阶段，先弃牌再引兵，引兵多了必然导致回合外手牌空虚、防御下降，被疯狂集火打光引兵反而得不偿失；屯牌与防御之间要留好余量。（来源：[2]）
- 利用装备区的牌发动引兵是提高引兵数量的主要手段；装备可在祖茂与二张等队友之间流转，二张直谏回去后继续用于引兵，形成配合。（来源：[3]）

### 绝地

- 绝地准备阶段选择：1.移去引兵牌将手牌补至体力上限；2.将引兵牌交给体力值不大于你的其他角色，其回复1点体力并摸等量牌。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（祖茂）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 引兵**（祖茂）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 绝地**（祖茂）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **回复 · 绝地**（祖茂）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zumao
```
