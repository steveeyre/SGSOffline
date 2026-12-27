---
schema: 3
id: sunquan_zhi
name: 志孙权
status: auto-draft
sourceHash: f750be8032bc69d5f937fee245447bf799f7e6f46ff0aa8c183d2e8fcfe52b0e
---

# 志孙权（sunquan_zhi）

## 形态详情

- 技能组：志孙权（sunquan_zhi）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：10（长文本技能：镇舷）
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`f750be8032bc`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 志孙权（sunquan_zhi） | 4 / male / wu | `brawl` | 牌差 / 多摸牌 | 承帆、镇舷 | auto-draft |

### 志孙权（sunquan_zhi）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：无
- 副标签：额外摸牌、菜刀/多刀
- 技能：承帆（`sunquan_zhi_chengfan`）、镇舷（`sunquan_zhi_zhenxian`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 镇舷**：「镇舷」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 承帆（sunquan_zhi_chengfan）

- 志孙权（sunquan_zhi） · `sunquan_zhi_chengfan`（锁定技（locked）；on_game_start）
  - 权威描述：锁定技，游戏开始时，你获得2个“志”（你至多拥有8个“志”）。摸牌阶段，你改为从牌堆或弃牌堆获得X张点数在6到5+X之间的牌（X为“志”的数量）。
  - 引用：实现 3 处（`src/engine/game-actions/sunquan-zhi-skills.ts`×2、`src/engine/turn-phase-flow.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-guojia-sp.ts`×1、`checks/engine/_checks-sunquan-zhi.ts`×1）；登记：否
- 文本一致性：一致

### 镇舷（sunquan_zhi_zhenxian）

- 志孙权（sunquan_zhi） · `sunquan_zhi_zhenxian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限X次（X为出牌阶段开始时“志”的数量），你可以重铸一张牌。若此牌与你本阶段以此法重铸过的牌点数相同，你获得一个“志”；若此牌与你本阶段以此法重铸的上一张牌点数相差1，你可以失去一个“志”并使用此牌，你以此法使用牌无距离和次数限制。
  - 引用：实现 5 处（`src/engine/game-actions/sunquan-zhi-skills.ts`×3、`src/engine/skill-limit.ts`×1、`src/engine/turn-action-phase.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 12 处（`checks/engine/_checks-sunquan-zhi.ts`×9、`checks/engine/_checks-otherwise.ts`×2、`checks/engine/_checks-guojia-sp.ts`×1）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（志孙权）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 承帆**（志孙权）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 承帆**（志孙权）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 镇舷**（志孙权）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **目标 · 镇舷**（志孙权）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 镇舷**（志孙权）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunquan_zhi
```
