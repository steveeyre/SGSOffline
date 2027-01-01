---
schema: 3
id: zhaoang
name: 赵昂
status: auto-draft
sourceHash: 01b519c8d4d25f994e4e23710810b4640234f7afb350baa507fa1f4945561006
---

# 赵昂（zhaoang）

## 形态详情

- 技能组：赵昂（zhaoang）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：8（长文本技能：夙守）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`01b519c8d4d2`

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 副标签：辅助/团队保护、失去体力
- 技能：忠节（`zhaoang_zhongjie`）、夙守（`zhaoang_sushou`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 忠节**：「忠节」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 忠节**：「忠节」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **卖血安全线 · 夙守**：「夙守」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 夙守**：「夙守」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 忠节（zhaoang_zhongjie）

- 赵昂（zhaoang） · `zhaoang_zhongjie`（被动技（passive）；濒死时（on_dying））
  - 权威描述：每轮限一次，当一名角色因失去体力而进入濒死状态时，你可以令其回复1点体力并摸一张牌。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/dying.ts`×1、`src/engine/game-actions/zhaoang-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-zhaoang.ts`×4）；登记：否
- 文本一致性：一致

### 夙守（zhaoang_sushou）

- 赵昂（zhaoang） · `zhaoang_sushou`（被动技（passive）；on_action_start）
  - 权威描述：一名角色的出牌阶段开始时，若其手牌数是全场唯一最多的，你可以失去1点体力并摸X张牌。若此时不是你的回合内，你观看当前回合角色一半数量的手牌（向下取整），你可以用至多X张手牌替换其中等量的牌。（X为你已损失的体力值）
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/zhaoang-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-zhaoang.ts`×4）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（赵昂）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 忠节**（赵昂）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 忠节**（赵昂）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 忠节**（赵昂）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **回复 · 忠节**（赵昂）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 夙守**（赵昂）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 夙守**（赵昂）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhaoang
```
