---
schema: 3
id: xuyou_mou
name: 谋许攸
status: auto-draft
sourceHash: 5f11b668801a8decef188865de1080663d0fa635197e46cc2cfc22513bb7ac4e
---

# 谋许攸（xuyou_mou）

## 形态详情

- 技能组：谋许攸（xuyou_mou）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`5f11b668801a`
- 同族其他技能组（技能组不同，不合并）：[SP许攸（xuyou_sp）](../generals/xuyou_sp.md)、[许攸（xuyou）](../generals/xuyou.md)

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：谋（基武将：许攸（xuyou））
- 技能：谟猷（`xuyou_mou_mouyou`）、恃傲（`xuyou_mou_shiao`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 谟猷**：「谟猷」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 谟猷**：「谟猷」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **代价取舍 · 恃傲**：「恃傲」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 技能组与差异

### 谟猷（xuyou_mou_mouyou）

- 谋许攸（xuyou_mou） · `xuyou_mou_mouyou`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你每回合累计使用两张牌结算结束后，你可以摸三张牌且你本回合使用牌无距离限制，然后弃置一种花色的手牌。若你的手牌包含的类别数小于3，你本回合：使用下一张基本牌无次数限制，使用下一张锦囊牌不能被响应。
  - 引用：实现 6 处（`src/engine/game-actions/card-play-tricks.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/base.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-mou-new-batch.ts`×3）；登记：否
- 文本一致性：一致

### 恃傲（xuyou_mou_shiao）

- 谋许攸（xuyou_mou） · `xuyou_mou_shiao`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你的非装备牌进入弃牌堆时，若此牌：被使用且造成过伤害/被弃置而进入弃牌堆，本回合你摸牌时，摸牌数+1/-1。
  - 引用：实现 1 处（`src/engine/game-actions/mou-new-batch-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-mou-new-batch.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋许攸）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 谟猷**（谋许攸）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 谟猷**（谋许攸）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 谟猷**（谋许攸）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 谟猷**（谋许攸）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 谟猷**（谋许攸）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 恃傲**（谋许攸）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 恃傲**（谋许攸）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuyou_mou
```
