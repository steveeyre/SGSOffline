---
schema: 3
id: luyusheng
name: 陆郁生
status: auto-draft
sourceHash: ae18f9aff9c00fda9be83cfd7c92bca78b7bbe4beceb3482fc1f212dcaeef816
guideCovers: ["代价取舍·润微","补牌分配·润微","卖血安全线·藏心","代价取舍·藏心"]
---

# 陆郁生（luyusheng）

## 形态详情

- 技能组：陆郁生（luyusheng）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`ae18f9aff9c0`
- 同族其他技能组（技能组不同，不合并）：[族陆郁生（luyusheng_zu）](../generals/luyusheng_zu.md)

- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：无
- 技能：润微（`luyusheng_runwei`）、藏心（`luyusheng_cangxin`）
- 审校状态：auto-draft

## 技能组与差异

### 润微（luyusheng_runwei）

- 陆郁生（luyusheng） · `luyusheng_runwei`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：已受伤角色的弃牌阶段开始时，你可以选择一项：1.令其摸一张牌且此阶段手牌上限-1；2.令其弃置一张牌且此阶段手牌上限+1。
  - 引用：实现 6 处（`src/engine/turn-discard-phase.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-brawl-defense-5.ts`×3、`checks/engine/_checks-buzhi.ts`×2、`checks/engine/_checks-spec-optional-13.ts`×2）；登记：否
- 文本一致性：一致

### 藏心（luyusheng_cangxin）

- 陆郁生（luyusheng） · `luyusheng_cangxin`（锁定技（locked）；摸牌阶段（on_draw_cards））
  - 权威描述：锁定技，摸牌阶段开始时，你展示牌堆底三张牌并摸等于其中♥牌数张牌。当你受到伤害时，你展示牌堆底三张牌并弃置其中任意张牌，若包含♥牌，防止此伤害。
  - 引用：实现 7 处（`src/engine/game-actions/buzhi-skills.ts`×5、`src/engine/hand-tendency.ts`×1、`src/engine/turn-phase-flow.ts`×1）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-buzhi.ts`×2、`checks/engine/_checks-brawl-defense-5.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [陆郁生武将技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/562)
- [2] [【武将攻略】红桃在底，万人敌——陆郁生（站点：TapTap）](https://www.taptap.cn/moment/469085188333243484)

### 润微

- 已受伤角色的弃牌阶段开始时，二选一：令其摸一张牌且此阶段手牌上限-1；或令其弃置一张牌且此阶段手牌上限+1。（来源：[1]）
- 润微代价取舍：缺牌队友选摸牌（手牌上限下降，注意别被逼着弃关键牌）；手牌溢出或需要压手牌的队友选弃牌（上限+1可留装备）。（来源：[1]）
- 润微补牌分配：只对已受伤角色发动；优先补被拆顺、断防的队友，满血角色不是目标。（来源：[1]）
- 润微可弃装备区的牌换来手牌上限+1，队友有多余防具时优先走弃牌项，把装备留给后续回合。（来源：[2]）

### 藏心

- 锁定技，摸牌阶段开始时展示牌堆底三张牌，摸等于其中红桃牌数的牌；受到伤害时再展示牌堆底三张并弃置任意张，若包含红桃牌，防止此伤害。（来源：[1]）
- 藏心卖血安全线：红桃牌在牌堆底即可防伤，每回合受伤都可尝试；无红桃时伤害照受，别把自己当成稳定卖血将。（来源：[1]）
- 藏心代价取舍：防伤靠弃掉牌堆底的红桃，不需要弃自己手牌；摸牌数随底三红桃数量波动，摸到的牌优先留防御。（来源：[1]）
- 藏心除体力流失外可防任意形式伤害，只要弃置一张底三红桃即可防住；血线紧张时优先靠藏心兜底，不要主动卖血。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（陆郁生）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 润微**（陆郁生）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 润微**（陆郁生）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 润微**（陆郁生）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **机制 · 藏心**（陆郁生）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 藏心**（陆郁生）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **边界 · 藏心**（陆郁生）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luyusheng
```
