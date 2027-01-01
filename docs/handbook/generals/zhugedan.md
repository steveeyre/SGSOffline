---
schema: 3
id: zhugedan
name: 诸葛诞
status: auto-draft
sourceHash: f34c5461072ad79168b8d318ed8fd61f9a3500d42807fcd77102f666edc9fe76
---

# 诸葛诞（zhugedan）

## 形态详情

- 技能组：诸葛诞（zhugedan）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：4
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`f34c5461072a`
- 同族其他技能组（技能组不同，不合并）：[族诸葛诞（zhugedan_zu）](../generals/zhugedan_zu.md)、[闪诸葛诞（zhugedan_shan）](../generals/zhugedan_shan.md)

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：功獒（`zhugedan_gongao`）、举义（`zhugedan_juyi`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 功獒**：「功獒」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 技能组与差异

### 功獒（zhugedan_gongao）

- 诸葛诞（zhugedan） · `zhugedan_gongao`（锁定技（locked）；濒死时（on_dying））
  - 权威描述：锁定技，每当一名其他角色首次进入濒死时，你增加一点体力上限，然后回复一点体力。
  - 引用：实现 1 处（`src/engine/game-actions/futong-zhugedan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-new-batch-1229.ts`×1）；登记：否
- 文本一致性：一致

### 举义（zhugedan_juyi）

- 诸葛诞（zhugedan） · `zhugedan_juyi`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段开始时，若你已受伤且体力上限大于存活角色数，你须将手牌摸至体力上限，然后获得技能“崩坏”和“威重”。
  - 引用：实现 1 处（`src/engine/turn-start-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-new-batch-1229.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（诸葛诞）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **机制 · 功獒**（诸葛诞）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 功獒**（诸葛诞）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **回复 · 功獒**（诸葛诞）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 举义**（诸葛诞）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugedan
```
