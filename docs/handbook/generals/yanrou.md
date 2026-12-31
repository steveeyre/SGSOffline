---
schema: 3
id: yanrou
name: 阎柔
status: auto-draft
sourceHash: 195ccab094e1d44e2734668c59da43b1f33cbd5ea49c69239736870d1d0f6965
guideCovers: ["代价取舍·仇讨","使用时机·襄戌","补牌分配·襄戌"]
---

# 阎柔（yanrou）

## 形态详情

- 技能组：阎柔（yanrou）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`195ccab094e1`

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：仇讨（`yanrou_choutao`）、襄戌（`yanrou_xiangxu`）
- 审校状态：auto-draft

## 技能组与差异

### 仇讨（yanrou_choutao）

- 阎柔（yanrou） · `yanrou_choutao`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】指定目标后/成为【杀】的目标后，你可以弃置此【杀】使用者的一张牌，令目标角色/你不能响应此【杀】。若使用者为你，此【杀】不计入次数。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/laiyinger-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-offense-11.ts`×3、`checks/engine/_checks-brawl-state.ts`×2）；登记：否
- 文本一致性：一致

### 襄戌（yanrou_xiangxu）

- 阎柔（yanrou） · `yanrou_xiangxu`（限定技（limited）；回合结束时（on_turn_end））
  - 权威描述：限定技，结束阶段，若你本回合造成过伤害，你可以令一名已受伤的角色回复X点体力并摸X张牌（X为你本回合造成的伤害值且至多为5）。
  - 引用：实现 4 处（`src/engine/game-actions/laiyinger-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-offense-11.ts`×3、`checks/engine/_checks-brawl-state.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 2 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀阎柔 技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/521)
- [2] [十周年新将速递 阎柔（站点：虎扑）](https://bbs.hupu.com/54861058.html)

### 仇讨

- 仇讨两用：进攻时配合自己的强命多刀，弃对方闪或防御牌后杀不可被抵消；被人杀时也可弃其牌反制。（来源：[1]）
- 仇讨弃使用者一张牌后杀不可被抵消，自己出杀时不计入次数；定位为可强命多刀、并通过造成的伤害值带来一次性辅助效果的进攻/辅助将。（来源：[2]）

### 襄戌

- 襄戌要先打出伤害再在结束阶段补回血线，目标选已受伤的队友；伤害值攒得越高回血摸牌越多，限定技整局一次，不要为小伤早交。（来源：[1]）
- 襄戌为本回合造成过伤害后才能在结束阶段发动，没造成伤害时不能补牌回血；伤害结算后再决定给哪位受伤队友回血摸牌。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（阎柔）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 仇讨**（阎柔）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 仇讨**（阎柔）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 襄戌**（阎柔）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 襄戌**（阎柔）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 襄戌**（阎柔）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **回复 · 襄戌**（阎柔）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yanrou
```
