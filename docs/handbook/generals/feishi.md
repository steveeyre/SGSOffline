---
schema: 3
id: feishi
name: 费诗
status: auto-draft
sourceHash: 85d5e2bcfaa9cbe2953a18a59535255198b104f34526c141cd6f23f21e50e3ad
---

# 费诗（feishi）

## 形态详情

- 技能组：费诗（feishi）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：8
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`85d5e2bcfaa9`

- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：攒和（`feishi_zanhe`）、按祚（`feishi_anzuo`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：费诗 的子流派是「特殊辅助」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **转化优先级 · 攒和**：「攒和」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 攒和**：「攒和」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **使用时机 · 按祚**：「按祚」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **发动时机 · 按祚**：「按祚」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 攒和（feishi_zanhe）

- 费诗（feishi） · `feishi_zanhe`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：当你需要使用基本牌时，可依次与你手牌数相差一、二、三的其他角色交换手牌，若因此交换了三次，你视为使用之；若你手牌数未减少，此技能本轮失效。
  - 引用：实现 1 处（`src/engine/game-actions/feishi-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-ai.ts`×4、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 按祚（feishi_anzuo）

- 费诗（feishi） · `feishi_anzuo`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可令一名角色加1点体力上限，其每回合首次：失去所有手牌后，回复1点体力；回满体力后，减1点体力上限。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/feishi-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_limited-offer-check.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（费诗）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 攒和**（费诗）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 攒和**（费诗）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 按祚**（费诗）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 按祚**（费诗）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 按祚**（费诗）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **回复 · 按祚**（费诗）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=feishi
```
