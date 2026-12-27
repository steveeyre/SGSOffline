---
schema: 3
id: guanyu_sp
name: SP关羽
status: auto-draft
sourceHash: a3045f182cd0842bcd2f1daaceae68aff39a1e86050c2b2e9fd5547d3d32e4bb
---

# SP关羽（guanyu_sp）

## 形态详情

- 技能组：SP关羽（guanyu_sp）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：10（变体（SP）；无检查引用：义绝）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`a3045f182cd0`
- 同族其他技能组（技能组不同，不合并）：[关羽 / 界关羽（guanyu）](../generals/guanyu&guanyu_jie.md)、[谋关羽（guanyu_mou）](../generals/guanyu_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP关羽（guanyu_sp） | 4 / male / shu | `brawl` | 菜刀 / 多刀 | 武圣、义绝 | auto-draft |

### SP关羽（guanyu_sp）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：SP（基武将：关羽（guanyu））
- 副标签：辅助/特殊辅助
- 技能：武圣（`guanyu_sp_wusheng`）、义绝（`guanyu_sp_yijue`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 武圣**：「武圣」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **给牌目标 · 义绝**：「义绝」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **使用时机 · 义绝**：「义绝」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 技能组与差异

### 武圣（guanyu_sp_wusheng）

- SP关羽（guanyu_sp） · `guanyu_sp_wusheng`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可以将一张手牌当【杀】使用或打出。出牌阶段开始时，你可以令一名其他角色展示手牌，然后此阶段你对其使用的前X张【杀】无距离及次数限制且结算后你摸一张牌（X为其以此法展示的红色牌数）。
  - 引用：实现 14 处（`src/engine/game-actions/guanyu-sp-skills.ts`×7、`src/engine/game-actions/card-use.ts`×2、`src/engine/activation-preselect.ts`×1 等 7 个文件）；AI 7 处（`src/engine/ai-forecast.ts`×2、`src/engine/local-ai-play-candidates.ts`×2、`src/engine/ai-respond-helpers.ts`×1 等 5 个文件）；检查 3 处（`checks/engine/_checks-spec-optional-22.ts`×2、`checks/engine/_checks-guanyu-sp.ts`×1）；登记：否
- 文本一致性：一致

### 义绝（guanyu_sp_yijue）

- SP关羽（guanyu_sp） · `guanyu_sp_yijue`（锁定技（locked）；回合开始时（on_turn_start））
  - 权威描述：锁定技，准备阶段，其他角色依次选择是否交给你一张牌，然后以此法交给你牌的角色本回合首次受到你【杀】的伤害时，你防止此伤害。
  - 引用：实现 5 处（`src/engine/game-actions/guanyu-sp-skills.ts`×3、`src/engine/game-actions/brawl-passive-new-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP关羽）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 武圣**（SP关羽）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **目标 · 武圣**（SP关羽）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 武圣**（SP关羽）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 义绝**（SP关羽）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 义绝**（SP关羽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **边界 · 义绝**（SP关羽）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guanyu_sp
```
