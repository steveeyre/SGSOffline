---
schema: 3
id: zhangrang_mou
name: 谋张让
status: auto-draft
sourceHash: a86a9b0f32ac5470fce6c330e122259f2a5c4b0b63aaf4aab4cef6b338f4d7ca
---

# 谋张让（zhangrang_mou）

## 形态详情

- 技能组：谋张让（zhangrang_mou）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：11（变体（谋））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`a86a9b0f32ac`
- 同族其他技能组（技能组不同，不合并）：[张让（zhangrang）](../generals/zhangrang.md)

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：谋（基武将：张让（zhangrang））
- 技能：赂存（`zhangrang_mou_lucun`）、蜕生（`zhangrang_mou_tuisheng`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 赂存**：「赂存」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 赂存**：「赂存」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **使用时机 · 蜕生**：「蜕生」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 技能组与差异

### 赂存（zhangrang_mou_lucun）

- 谋张让（zhangrang_mou） · `zhangrang_mou_lucun`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每轮各限一次，你可视为使用一张有目标角色的基本或普通锦囊牌（未以此法使用），然后目标中手牌最多的随机一名角色将一张手牌置为“赂”。一个回合结束时，随机移去一张“赂”，你摸一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/xing-dongyun-huangzhong-zhangrang-skills.ts`×1）；AI 2 处（`src/engine/ai-reference-variants.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-xing-dongyun-huangzhong-zhangrang.ts`×3、`checks/engine/_checks-brawl-reference-96.ts`×1）；登记：否
- 文本一致性：一致

### 蜕生（zhangrang_mou_tuisheng）

- 谋张让（zhangrang_mou） · `zhangrang_mou_tuisheng`（限定技（limited）；回合开始时（on_turn_start））
  - 权威描述：限定技，准备阶段或当你进入濒死状态时，你可以重置本局使用过的牌名，然后选择一项并回复1点体力：1.将你所有手牌置为“赂”；2.你随机从弃牌堆中获得游戏轮数张重置前“赂存”使用牌名的牌。
  - 引用：实现 1 处（`src/engine/game-actions/xing-dongyun-huangzhong-zhangrang-skills.ts`×1）；AI 2 处（`src/engine/ai-reference-variants.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-reference-96.ts`×1、`checks/engine/_checks-xing-dongyun-huangzhong-zhangrang.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋张让）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 赂存**（谋张让）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 赂存**（谋张让）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 赂存**（谋张让）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 蜕生**（谋张让）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **次数 · 蜕生**（谋张让）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 蜕生**（谋张让）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **回复 · 蜕生**（谋张让）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangrang_mou
```
