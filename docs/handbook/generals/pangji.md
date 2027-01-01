---
schema: 3
id: pangji
name: 逄纪
status: auto-draft
sourceHash: 7ca53be2eb3e206d3c2bc28830f2c413669c6b60ce8fae519002aacd0990e167
---

# 逄纪（pangji）

## 形态详情

- 技能组：逄纪（pangji）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`7ca53be2eb3e`

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：愎果（`pangji_biguo`）、斗誉（`pangji_douyu`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 愎果**：「愎果」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 斗誉**：「斗誉」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 愎果（pangji_biguo）

- 逄纪（pangji） · `pangji_biguo`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段结束时，你可弃置一张牌，改为从牌堆中展示并获得每个类型的牌各一张。然后你本回合成为牌的目标后，你可以迸点，没赢的角色本回合不能使用或打出与双方迸点牌类型相同的牌。
  - 引用：实现 5 处（`src/engine/game-actions/mou-new-batch-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/pindian.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-mou-new-batch.ts`×2）；登记：否
- 文本一致性：一致

### 斗誉（pangji_douyu）

- 逄纪（pangji） · `pangji_douyu`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你的迸点牌亮出前，你可以与对方交换迸点牌，若你赢，你摸两张牌。
  - 引用：实现 5 处（`src/engine/game-actions/pindian.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/mou-new-batch-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-mou-new-batch.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（逄纪）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 愎果**（逄纪）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **代价 · 愎果**（逄纪）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 斗誉**（逄纪）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=pangji
```
