---
schema: 3
id: yangzhi
name: 杨芷
status: auto-draft
sourceHash: cc272cec3a14791bc4a30b4ffba9388bcd704ce0d0508baf469a397c3b97eb23
---

# 杨芷（yangzhi）

## 形态详情

- 技能组：杨芷（yangzhi）
- 定位：辅助 / 进攻辅助
- 合并形态数：1
- 审校优先级：8（长文本技能：婉嫕）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`cc272cec3a14`

- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：无
- 技能：怀霜（`yangzhi_huaishuang`）、婉嫕（`yangzhi_wanyi`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 怀霜**：「怀霜」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **转化优先级 · 婉嫕**：「婉嫕」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **补牌分配 · 婉嫕**：「婉嫕」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 怀霜（yangzhi_huaishuang）

- 杨芷（yangzhi） · `yangzhi_huaishuang`（锁定技（locked）；回合结束时（on_turn_end））
  - 权威描述：锁定技，结束阶段，你从牌堆/弃牌堆获得一张【桃】，然后失去1点体力。
  - 引用：实现 1 处（`src/engine/game-actions/liuling-yuanhuan-fuqian-yangzhi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-liuling-yuanhuan-fuqian-yangzhi.ts`×1）；登记：否
- 文本一致性：一致

### 婉嫕（yangzhi_wanyi）

- 杨芷（yangzhi） · `yangzhi_wanyi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：回合结束时，你可以选择一名其他角色并展示所有手牌直到你的下回合开始。当该角色于回合外需要使用或打出牌时，其可暗置你的一张明置手牌，然后视为使用或打出之。当你的明置手牌减少时，你可令一名手牌数小于你的角色摸一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/liuling-yuanhuan-fuqian-yangzhi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-liuling-yuanhuan-fuqian-yangzhi.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（杨芷）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **机制 · 怀霜**（杨芷）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 怀霜**（杨芷）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **回复 · 怀霜**（杨芷）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 婉嫕**（杨芷）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **结算 · 婉嫕**（杨芷）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yangzhi
```
