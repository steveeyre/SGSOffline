---
schema: 3
id: huanggai_jie
name: 界黄盖
status: auto-draft
sourceHash: a6b9c8f9ad644dcb76859dec5a1f19958e907a4210e1c2595df981b78e882a6d
---

# 界黄盖（huanggai_jie）

## 形态详情

- 技能组：界黄盖（huanggai_jie）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：9（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`a6b9c8f9ad64`
- 同族其他技能组（技能组不同，不合并）：[黄盖（huanggai）](../generals/huanggai.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界黄盖（huanggai_jie） | 4 / male / wu | `brawl` | 菜刀 / 多刀 | 苦肉、诈降 | auto-draft |

### 界黄盖（huanggai_jie）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：界（基武将：黄盖（huanggai））
- 技能：苦肉（`huanggai_jie_kurou`）、诈降（`huanggai_zhaxiang`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 苦肉**：「苦肉」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **卖血安全线 · 苦肉**：「苦肉」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 诈降**：「诈降」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 苦肉（huanggai_kurou）

- 界黄盖（huanggai_jie） · `huanggai_jie_kurou`（被动技（passive）；on_hp_changed）
  - 权威描述：①出牌阶段开始时，你可以交给一名其他角色一张牌，然后你失去1点体力（若你以此法交出的牌为【桃】或者【酒】，则你改为失去2点体力）；②当你失去1点体力后，你获得2点“护甲”（护甲值上限为5）
  - 引用：实现 16 处（`src/engine/game-actions/huanggai-skills.ts`×4、`src/engine/general-meta.ts`×4、`src/engine/game-actions/options.ts`×2 等 8 个文件）；AI 6 处（`src/engine/ai-keep.ts`×2、`src/engine/local-ai-play.ts`×2、`src/engine/local-ai.ts`×2）；检查 19 处（`checks/engine/_checks-engine-rules.ts`×6、`checks/engine/_checks-skills-1.ts`×4、`checks/engine/_variant-text-data.ts`×2 等 7 个文件）；登记：否
- 文本一致性：一致

### 诈降（huanggai_zhaxiang）

- 界黄盖（huanggai_jie） · `huanggai_zhaxiang`（锁定技（locked）；摸牌阶段（on_draw_cards））
  - 权威描述：锁定技，①摸牌阶段，你多摸X张牌；②你每回合使用的前X张牌无距离与次数限制且不能被响应。（X为你已损失的体力值）
  - 引用：实现 13 处（`src/engine/general-meta.ts`×8、`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/huanggai-skills.ts`×1 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/modes/_checks-oddity.ts`×2、`checks/engine/_checks-brawl-offense-4.ts`×1、`checks/engine/_checks-skills-2.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界黄盖）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 苦肉**（界黄盖）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 苦肉**（界黄盖）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **回复 · 苦肉**（界黄盖）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **机制 · 诈降**（界黄盖）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 诈降**（界黄盖）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 诈降**（界黄盖）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huanggai_jie
```
