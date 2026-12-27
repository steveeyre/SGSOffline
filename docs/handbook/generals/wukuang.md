---
schema: 3
id: wukuang
name: 吴匡
status: auto-draft
sourceHash: 01959883e30eb460d16c72e1dfb78b6eeb54c638b9781d25804477c6a6b0ac2b
---

# 吴匡（wukuang）

## 形态详情

- 技能组：吴匡（wukuang）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`01959883e30e`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 吴匡（wukuang） | 4 / male / qun | `brawl` | 控制 / 影响手牌 | 联诛 | auto-draft |

### 吴匡（wukuang）

- 定位：控制 / 影响手牌
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：联诛（`wukuang_lianzhu`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 联诛**：「联诛」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 联诛（wukuang_lianzhu）

- 吴匡（wukuang） · `wukuang_lianzhu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段各限一次，你可以将手牌数调整至1/3/5，然后本回合无法整理手牌且使用最中间的牌无距离与次数限制。
  - 引用：实现 1 处（`src/engine/game-actions/wukuang-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-wukuang.ts`×4、`checks/engine/_checks-preselect-options.ts`×2、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（吴匡）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 联诛**（吴匡）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 联诛**（吴匡）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 联诛**（吴匡）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wukuang
```
