---
schema: 3
id: malun
name: 马伦
status: auto-draft
sourceHash: 2d1a631e673bc7c033ba2768a717fee69503c93fc43ab123e8d5ccde064ab2c5
---

# 马伦（malun）

## 形态详情

- 技能组：马伦（malun）
- 定位：牌差 / 利用废牌
- 合并形态数：1
- 审校优先级：8
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`2d1a631e673b`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 马伦（malun） | 3 / female / qun | `brawl` | 牌差 / 利用废牌 | 辩眉、营盈 | auto-draft |

### 马伦（malun）

- 定位：牌差 / 利用废牌
- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：无
- 技能：辩眉（`malun_bianmei`）、营盈（`malun_yingying`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 辩眉**：「辩眉」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 辩眉**：「辩眉」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **转化优先级 · 营盈**：「营盈」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 营盈**：「营盈」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 辩眉（malun_bianmei）

- 马伦（malun） · `malun_bianmei`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以与一名手牌比你多一张的角色拼点，赢者可以摸一张牌，或摸两张牌并令对方收回拼点牌，若你赢，你可以再一次发动“辩眉”。
  - 引用：实现 2 处（`src/engine/game-actions/pindian.ts`×1、`src/engine/game-actions/zhangni-skills.ts`×1）；AI 10 处（`src/engine/local-ai-play-candidates.ts`×9、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-ai.ts`×2、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 营盈（malun_yingying）

- 马伦（malun） · `malun_yingying`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以将手牌数调整为手牌上限，视为使用或打出一张【杀】或【闪】。若你因“营盈”累计的摸牌数大于弃牌数，则你只能通过弃牌发动“营盈”。
  - 引用：实现 1 处（`src/engine/game-actions/zhangni-skills.ts`×1）；AI 8 处（`src/engine/local-ai-play-candidates.ts`×7、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-ai.ts`×1、`checks/engine/_checks-engine-rules.ts`×1、`checks/engine/_checks-preselect-options.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（马伦）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 辩眉**（马伦）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 辩眉**（马伦）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 营盈**（马伦）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 营盈**（马伦）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 营盈**（马伦）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=malun
```
