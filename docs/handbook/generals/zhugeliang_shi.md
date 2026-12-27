---
schema: 3
id: zhugeliang_shi
name: 势诸葛亮
status: auto-draft
sourceHash: 950aa6a2399452c73e90d7e8337d33754687bfb1cdef7ab4be62a98c7fa7b3e4
---

# 势诸葛亮（zhugeliang_shi）

## 形态详情

- 技能组：势诸葛亮（zhugeliang_shi）
- 定位：控制 / 特殊控制
- 合并形态数：1
- 审校优先级：12（变体（势）；无检查引用：空城）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`950aa6a23994`
- 同族其他技能组（技能组不同，不合并）：[诸葛亮 / 界诸葛亮（zhugeliang）](../generals/zhugeliang&zhugeliang_jie.md)、[SP诸葛亮（zhugeliang_sp）](../generals/zhugeliang_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 势诸葛亮（zhugeliang_shi） | 3 / male / shu | `brawl` | 控制 / 特殊控制 | 空城、远虑 | auto-draft |

### 势诸葛亮（zhugeliang_shi）

- 定位：控制 / 特殊控制
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：势（基武将：诸葛亮（zhugeliang））
- 技能：空城（`zhugeliang_shi_kongcheng`）、远虑（`zhugeliang_shi_yuanlv`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：势诸葛亮 的子流派是「特殊控制」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **卖血安全线 · 空城**：「空城」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **卖血安全线 · 远虑**：「远虑」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 技能组与差异

### 空城（zhugeliang_shi_kongcheng）

- 势诸葛亮（zhugeliang_shi） · `zhugeliang_shi_kongcheng`（被动技（passive）；on_used_as_target）
  - 权威描述：你成为伤害类牌目标时，你可令此牌伤害+1，然后使用者选择一项1.此牌无效2.若你未因此受到伤害，其失去一点体力。
  - 引用：实现 1 处（`src/engine/game-actions/wukuang-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 远虑（zhugeliang_shi_yuanlv）

- 势诸葛亮（zhugeliang_shi） · `zhugeliang_shi_yuanlv`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：一名角色的回合结束时，若你本回合未受到伤害，你可以获得一张本回合内进入弃牌堆的牌（每轮每种牌名限一次）。
  - 引用：实现 1 处（`src/engine/game-actions/wukuang-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（势诸葛亮）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 空城**（势诸葛亮）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **边界 · 空城**（势诸葛亮）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 远虑**（势诸葛亮）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 远虑**（势诸葛亮）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugeliang_shi
```
