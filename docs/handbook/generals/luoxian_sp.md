---
schema: 3
id: luoxian_sp
name: SP罗宪
status: auto-draft
sourceHash: cd63859dfefd0d252f53983870feeb432195e9d52c4d6d221c41282d86d3d762
---

# SP罗宪（luoxian_sp）

## 形态详情

- 技能组：SP罗宪（luoxian_sp）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：5（变体（SP））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`cd63859dfefd`
- 同族其他技能组（技能组不同，不合并）：[罗宪（luoxian）](../generals/luoxian.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP罗宪（luoxian_sp） | 4 / male / shu | `brawl` | 牌差 / 多摸牌 | 果毅 | auto-draft |

### SP罗宪（luoxian_sp）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：SP（基武将：罗宪（luoxian））
- 技能：果毅（`luoxian_sp_guoyi`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 果毅**：「果毅」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 果毅（luoxian_sp_guoyi）

- SP罗宪（luoxian_sp） · `luoxian_sp_guoyi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：你失去过的牌的回合结束时，你可以根据失去牌类型数依次执行到某一项：1、卜算3；2、摸两张牌；3、造成1点伤害。
  - 引用：实现 1 处（`src/engine/game-actions/luoxian-sp-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-14.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP罗宪）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 果毅**（SP罗宪）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luoxian_sp
```
