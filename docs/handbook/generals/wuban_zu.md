---
schema: 3
id: wuban_zu
name: 族吴班
status: auto-draft
sourceHash: cf07a1462be774cd301befabb2715bd0dfc3a36a0ae326082254deabfab82f7b
guideCovers: ["发动时机·斩钉"]
---

# 族吴班（wuban_zu）

## 形态详情

- 技能组：族吴班（wuban_zu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：14（变体（族）；无检查引用：穆荫）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`cf07a1462be7`

- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 副标签：额外摸牌、菜刀/多刀
- 技能：斩钉（`wuban_zu_zhanding`）、穆荫（`wuban_zu_muyin`）
- 审校状态：auto-draft

## 技能组与差异

### 斩钉（wuban_zu_zhanding）

- 族吴班（wuban_zu） · `wuban_zu_zhanding`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：可将若干张牌当【杀】使用并令你本回合手牌上限-1：若造成伤害，你将手牌数调整至手牌上限；若未造成伤害，此【杀】不计入次数限制。
  - 引用：实现 3 处（`src/engine/game-actions/buzhi-skills.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 12 处（`checks/engine/_checks-wu-zu.ts`×5、`checks/engine/_checks-ai.ts`×4、`checks/repo/_selectors-check.ts`×2 等 4 个文件）；登记：是
- 文本一致性：一致

### 穆荫（wuban_zu_muyin）

- 族吴班（wuban_zu） · `wuban_zu_muyin`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以令一名手牌上限不为全场最多的同族角色手牌上限+1。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-hooks.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [族吴班斩钉穆荫技能介绍（站点：三国杀官网）](https://www.sanguosha.com/hero/529)
- [2] [族吴班实战定位与同族配合（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&ordertype=1&tid=1742518)
- [3] [族吴班制图与技能拆解（站点：哔哩哔哩专栏）](https://www.bilibili.com/read/cv20876047/?opus_fallback=1)

### 斩钉

- **发动时机**：出牌阶段手牌富余时再斩钉，把多余手牌压出去打伤害；本回合手牌上限已经降低，不要留一堆牌被回合结束弃掉。（来源：[1]）
- 未造成伤害的斩钉不计入杀次数限制，可用来试探对手闪、续爆下一刀；造成伤害后手牌调到上限，优先留防御牌。（来源：[1]）
- 斩钉多牌当杀是一次性爆发，选择满血或能被队友集火的目标，争取打出伤害把手牌调到上限，避免空砍亏手牌上限。（来源：[2]）
- 斩钉投入的牌越多，本回合手牌上限压得越低；开局手牌少、血线低时先穆荫补上限，别开局就把牌全砍空。（来源：[3]）

### 穆荫

- 准备阶段可令一名手牌上限不为全场最多的同族角色手牌上限 +1；先给握有关键牌的同族留牌空间，再发动斩钉倾泻手牌。（来源：[2]）
- 穆荫只能作用于手牌上限不为全场最多的同族，给队友留上限时注意不要把目标顶成全场最多。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族吴班）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 斩钉**（族吴班）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **留牌 · 斩钉**（族吴班）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **时机 · 穆荫**（族吴班）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **留牌 · 穆荫**（族吴班）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wuban_zu
```
