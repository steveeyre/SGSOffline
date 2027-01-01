---
schema: 3
id: pang_yu
name: 庞淯
status: auto-draft
sourceHash: 3e0654461888833a24bcb3ee193df4e08dd51b59e4c5db7454de8e5eeebcbc92
---

# 庞淯（pang_yu）

## 形态详情

- 技能组：庞淯（pang_yu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`3e0654461888`

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：伏剑（`pangyu_fujian`）、感义（`pangyu_ganyi`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 伏剑**：「伏剑」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 伏剑**：「伏剑」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 感义**：「感义」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 伏剑（pangyu_fujian）

- 庞淯（pang_yu） · `pangyu_fujian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以将最后一张手牌当作【无中生有】使用。你于出牌阶段使用普通锦囊牌不能被响应。
  - 引用：实现 2 处（`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/pangyu-xiahoushang-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-pang-yu-xiahou-shang.ts`×1）；登记：否
- 文本一致性：一致

### 感义（pangyu_ganyi）

- 庞淯（pang_yu） · `pangyu_ganyi`（锁定技（locked）；摸牌阶段（on_draw_cards））
  - 权威描述：锁定技，所有角色摸牌阶段改为摸一张牌，然后上家与下家各摸一张牌
  - 引用：实现 1 处（`src/engine/game-actions/pangyu-xiahoushang-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-pang-yu-xiahou-shang.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（庞淯）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 伏剑**（庞淯）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 伏剑**（庞淯）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **机制 · 感义**（庞淯）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=pang_yu
```
