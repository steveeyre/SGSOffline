---
schema: 3
id: xiahouhui
name: 夏侯徽
status: auto-draft
sourceHash: eccfe291e97c869e0a6a19ba854f4475b2123b40e4bfcc2db71b7365cf635fb1
---

# 夏侯徽（xiahouhui）

## 形态详情

- 技能组：夏侯徽（xiahouhui）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：10
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`eccfe291e97c`

- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：无
- 技能：宜室（`xiahouhui_yishi`）、识度（`xiahouhui_shidu`）、追德（`xiahouhui_zhuide`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 宜室**：「宜室」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 宜室**：「宜室」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **卖血安全线 · 识度**：「识度」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 识度**：「识度」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 追德**：「追德」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 宜室（xiahouhui_yishi）

- 夏侯徽（xiahouhui） · `xiahouhui_yishi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置若干张点数之和为13的牌，然后摸两倍数量的牌。以此法获得的牌中，黑色牌本回合无距离和次数限制，红色牌本回合不计入手牌上限。
  - 引用：实现 1 处（`src/engine/game-actions/xiahouhui-guohuai-hanfu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-xiahouhui-guohuai-hanfu.ts`×3、`checks/engine/ai-wiring-baseline.ts`×2）；登记：否
- 文本一致性：一致

### 识度（xiahouhui_shidu）

- 夏侯徽（xiahouhui） · `xiahouhui_shidu`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，你可以进行一次判定，然后若你弃置若干张点数之和与判定结果点数相同的牌，你回复1点体力。
  - 引用：实现 5 处（`src/engine/game-actions/judge.ts`×2、`src/engine/game-actions/xiahouhui-guohuai-hanfu-skills.ts`×2、`src/engine/pending-context.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-xiahouhui-guohuai-hanfu.ts`×3）；登记：否
- 文本一致性：一致

### 追德（xiahouhui_zhuide）

- 夏侯徽（xiahouhui） · `xiahouhui_zhuide`（被动技（passive）；濒死时（on_dying））
  - 权威描述：你死亡时，可令一名其他角色摸四张不同牌名的基本牌。
  - 引用：实现 1 处（`src/engine/game-actions/xiahouhui-guohuai-hanfu-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-xiahouhui-guohuai-hanfu.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（夏侯徽）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 宜室**（夏侯徽）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 宜室**（夏侯徽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 宜室**（夏侯徽）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 宜室**（夏侯徽）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **目标 · 宜室**（夏侯徽）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 宜室**（夏侯徽）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **留牌 · 宜室**（夏侯徽）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 识度**（夏侯徽）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 识度**（夏侯徽）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 识度**（夏侯徽）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 识度**（夏侯徽）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **回复 · 识度**（夏侯徽）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 追德**（夏侯徽）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xiahouhui
```
