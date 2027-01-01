---
schema: 3
id: jiangwei_shen
name: 神姜维
status: auto-draft
sourceHash: 87c99c1a209363c5d521c3ab108c6d85be19ef3aa1ebdf963bfdb2902d51b461
---

# 神姜维（jiangwei_shen）

## 形态详情

- 技能组：神姜维（jiangwei_shen）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：13（变体（神））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`87c99c1a2093`
- 同族其他技能组（技能组不同，不合并）：[姜维 / 界姜维（jiangwei）](../generals/jiangwei&jiangwei_jie.md)、[谋姜维（jiangwei_mou）](../generals/jiangwei_mou.md)、[SP姜维（jiangwei_sp）](../generals/jiangwei_sp.md)

- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：神（基武将：姜维（jiangwei））
- 技能：天任（`jiangwei_shen_tianren`）、九伐（`jiangwei_shen_jiufa`）、平襄（`jiangwei_shen_pingxiang`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 天任**：「天任」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **使用时机 · 平襄**：「平襄」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **转化优先级 · 平襄**：「平襄」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 技能组与差异

### 天任（jiangwei_shen_tianren）

- 神姜维（jiangwei_shen） · `jiangwei_shen_tianren`（锁定技（locked）；弃牌阶段（on_discard））
  - 权威描述：锁定技，当有基本牌或普通锦囊牌不是因使用而进入弃牌堆后，你获得一个“天任”标记。当你的“天任”标记大于等于你的体力上限时，你移除等量的“天任”然后增加1点体力上限并摸两张牌。
  - 引用：实现 1 处（`src/engine/game-actions/wannian-jiangwei-shen-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-wannian-jiangwei-shen.ts`×1）；登记：否
- 文本一致性：一致

### 九伐（jiangwei_shen_jiufa）

- 神姜维（jiangwei_shen） · `jiangwei_shen_jiufa`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你每次使用或打出九张不同牌名的牌后，你可以亮出牌堆顶的九张牌，你选择并获得其中点数重复的牌各一张，其余的牌置入弃牌堆。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/wannian-jiangwei-shen-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-offense-78.ts`×2、`checks/engine/_checks-wannian-jiangwei-shen.ts`×1）；登记：否
- 文本一致性：一致

### 平襄（jiangwei_shen_pingxiang）

- 神姜维（jiangwei_shen） · `jiangwei_shen_pingxiang`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可以减9点体力上限。若如此做，你视为使用至多九张火【杀】。然后你失去“九伐”且本局游戏你的手牌上限改为体力上限。
  - 引用：实现 1 处（`src/engine/game-actions/wannian-jiangwei-shen-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-offense-78.ts`×1、`checks/engine/_checks-wannian-jiangwei-shen.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（神姜维）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 天任**（神姜维）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 九伐**（神姜维）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 九伐**（神姜维）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 平襄**（神姜维）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 平襄**（神姜维）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 平襄**（神姜维）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **结算 · 平襄**（神姜维）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 平襄**（神姜维）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=jiangwei_shen
```
