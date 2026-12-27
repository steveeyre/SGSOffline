---
schema: 3
id: jiping
name: 吉平
status: auto-draft
sourceHash: 410de72bfd87c004d54c39743bcb0f9f293e761e82d4f8a1a522914b2997479c
---

# 吉平（jiping）

## 形态详情

- 技能组：吉平（jiping）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：8
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`410de72bfd87`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 吉平（jiping） | 3 / male / qun | `brawl` | 牌差 / 多摸牌 | 酖毒、指誓 | auto-draft |

### 吉平（jiping）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：酖毒（`jiping_dandu`）、指誓（`jiping_zhishi`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 酖毒**：「酖毒」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 技能组与差异

### 酖毒（jiping_dandu）

- 吉平（jiping） · `jiping_dandu`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，其他角色的出牌阶段，其使用锦囊牌结算结束后，其于摸牌阶段外获得的锦囊牌均视为【毒】直至进入弃牌堆
  - 引用：实现 1 处（`src/engine/game-actions/jiping-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-1221.ts`×1）；登记：否
- 文本一致性：一致

### 指誓（jiping_zhishi）

- 吉平（jiping） · `jiping_zhishi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：你出牌阶段使用【杀】的次数上限 +X（X 为“指”的数量）。回合结束时，若你本回合的剩余可使用【杀】次数为 0，你可摸牌至手牌上限并获得一个“指”；若不为 0，你摸剩余可使用【杀】次数张牌。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/jiping-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-1221.ts`×3）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（吉平）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 酖毒**（吉平）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 酖毒**（吉平）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 指誓**（吉平）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **留牌 · 指誓**（吉平）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=jiping
```
