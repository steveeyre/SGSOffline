---
schema: 3
id: xufuren
name: 徐夫人
status: auto-draft
sourceHash: 1f04eed2d5fec11587ac3d762c28dfe0d220651285b93a2e0bab5d3ccf0b3197
---

# 徐夫人（xufuren）

## 形态详情

- 技能组：徐夫人（xufuren）
- 定位：控制 / 特殊控制
- 合并形态数：1
- 审校优先级：6
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`1f04eed2d5fe`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 徐夫人（xufuren） | 3 / female / wu | `brawl` | 控制 / 特殊控制 | 至柔、动刚 | auto-draft |

### 徐夫人（xufuren）

- 定位：控制 / 特殊控制
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：无
- 技能：至柔（`xufuren_zhiro`）、动刚（`xufuren_donggang`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：徐夫人 的子流派是「特殊控制」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **发动时机 · 至柔**：「至柔」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **转化优先级 · 动刚**：「动刚」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 技能组与差异

### 至柔（xufuren_zhiro）

- 徐夫人（xufuren） · `xufuren_zhiro`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以将【闪】当任意基本牌或普通锦囊牌使用，令你一个技能于你再使用X张牌之前或之后失效（X为此牌目标数）。
  - 引用：实现 1 处（`src/engine/game-actions/zaozhi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 动刚（xufuren_donggang）

- 徐夫人（xufuren） · `xufuren_donggang`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，在你的回合内，你的手牌除目标外视为弃牌堆顶的基本牌或普通锦囊牌。
  - 引用：实现 1 处（`src/engine/game-actions/zaozhi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（徐夫人）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 至柔**（徐夫人）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **机制 · 动刚**（徐夫人）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 动刚**（徐夫人）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xufuren
```
