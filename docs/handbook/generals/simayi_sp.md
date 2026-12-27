---
schema: 3
id: simayi_sp
name: SP司马懿
status: auto-draft
sourceHash: 536392b99232ef4b3ba7647d285f29d0d421feff274f2beb3acf04165b1f9231
---

# SP司马懿（simayi_sp）

## 形态详情

- 技能组：SP司马懿（simayi_sp）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：11（变体（SP））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`536392b99232`
- 同族其他技能组（技能组不同，不合并）：[司马懿 / 司马懿-竞（simayi）](../generals/simayi&simayi_jing.md)、[神司马懿（simayi_shen）](../generals/simayi_shen.md)、[闪司马懿（simayi_shan）](../generals/simayi_shan.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP司马懿（simayi_sp） | 4 / male / wei | `brawl` | 控制 / 影响手牌 | 伏枭、蓄逆 | auto-draft |

### SP司马懿（simayi_sp）

- 定位：控制 / 影响手牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：SP（基武将：司马懿（simayi））
- 技能：伏枭（`simayi_sp_fuxiao`）、蓄逆（`simayi_sp_xuying`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 蓄逆**：「蓄逆」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 技能组与差异

### 伏枭（simayi_sp_fuxiao）

- SP司马懿（simayi_sp） · `simayi_sp_fuxiao`（被动技（passive）；on_used_as_target）
  - 权威描述：其他角色使用牌指定你为目标时，若你武将牌正面朝上，你可以翻面并令此牌无效。一个回合结束时，若你武将牌背面朝上，你回复一点体力。
  - 引用：实现 1 处（`src/engine/game-actions/simayi-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-zhangfei-sp.ts`×1）；登记：否
- 文本一致性：一致

### 蓄逆（simayi_sp_xuying）

- SP司马懿（simayi_sp） · `simayi_sp_xuying`（被动技（passive）；on_hp_changed）
  - 权威描述：你回复体力时，可以改为蓄谋牌堆顶的两张牌；你翻至正面时，可以获得任意张蓄谋牌并令一名角色执行一个额外的判定阶段。此阶段内，你视为拥有“鬼才”。
  - 引用：实现 2 处（`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/simayi-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-zhangfei-sp.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP司马懿）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 伏枭**（SP司马懿）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 伏枭**（SP司马懿）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **回复 · 伏枭**（SP司马懿）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **边界 · 伏枭**（SP司马懿）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 蓄逆**（SP司马懿）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 蓄逆**（SP司马懿）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **结算 · 蓄逆**（SP司马懿）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **回复 · 蓄逆**（SP司马懿）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=simayi_sp
```
