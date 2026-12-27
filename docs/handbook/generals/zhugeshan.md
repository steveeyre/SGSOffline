---
schema: 3
id: zhugeshan
name: 诸葛尚
status: auto-draft
sourceHash: 106bfc301021425486bdd19d7346259cd59393806b743fdddcc579db097daab5
---

# 诸葛尚（zhugeshan）

## 形态详情

- 技能组：诸葛尚（zhugeshan）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：12
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`106bfc301021`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 诸葛尚（zhugeshan） | 3 / male / shu | `brawl` | 菜刀 / 多刀 | 驰阵、死地、捐生 | auto-draft |

### 诸葛尚（zhugeshan）

- 定位：菜刀 / 多刀
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：驰阵（`zhugeshan_chizhen`）、死地（`zhugeshan_sidi`）、捐生（`zhugeshan_junsheng`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 驰阵**：「驰阵」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 驰阵**：「驰阵」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **使用时机 · 捐生**：「捐生」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **发动时机 · 捐生**：「捐生」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 驰阵（zhugeshan_chizhen）

- 诸葛尚（zhugeshan） · `zhugeshan_chizhen`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以将三张牌或最后一张手牌当作无次数限制的【杀】或【决斗】使用，然后你选择一项：1.下次仅能以另一种方式转化；2.下次仅能转化为另一种牌名。背水：此牌伤害+1。
  - 引用：实现 1 处（`src/engine/game-actions/lvdai-zhugeshan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/repo/_selectors-check.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 死地（zhugeshan_sidi）

- 诸葛尚（zhugeshan） · `zhugeshan_sidi`（被动技（passive）；濒死时（on_dying））
  - 权威描述：你进入濒死状态时，你可以将手牌摸至体力上限并横置两名角色，若其中包含你，你回复1点体力。
  - 引用：实现 1 处（`src/engine/game-actions/lvdai-zhugeshan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 捐生（zhugeshan_junsheng）

- 诸葛尚（zhugeshan） · `zhugeshan_junsheng`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，若你没有手牌，你可以对自己造成1点火焰伤害，然后获得所有本回合进入弃牌堆的牌。
  - 引用：实现 1 处（`src/engine/game-actions/lvdai-zhugeshan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-active.ts`×1、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（诸葛尚）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 驰阵**（诸葛尚）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 驰阵**（诸葛尚）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 死地**（诸葛尚）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **联动 · 死地**（诸葛尚）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **回复 · 死地**（诸葛尚）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 捐生**（诸葛尚）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 捐生**（诸葛尚）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 捐生**（诸葛尚）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugeshan
```
