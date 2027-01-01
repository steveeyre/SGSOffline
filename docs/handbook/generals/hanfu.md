---
schema: 3
id: hanfu
name: 韩馥
status: auto-draft
sourceHash: 7b252fcc025db4606119f6b27aa7bdabe021fd530d06314b3a3007205afda3c9
---

# 韩馥（hanfu）

## 形态详情

- 技能组：韩馥（hanfu）
- 定位：辅助 / 进攻辅助
- 合并形态数：1
- 审校优先级：4
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`7b252fcc025d`

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：节应（`hanfu_jieying`）、危迫（`hanfu_weipo`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 危迫**：「危迫」的给牌/分配目标：给谁、给什么、自己至少留几张？

## 技能组与差异

### 节应（hanfu_jieying）

- 韩馥（hanfu） · `hanfu_jieying`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以选择一名其他角色，该角色下回合使用仅指定一个目标的【杀】或普通锦囊牌无距离限制且可多指定一个目标，且当其造成伤害后，其无法再使用牌直到回合结束。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/xiahouhui-guohuai-hanfu-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-offense-78.ts`×2、`checks/engine/_checks-xiahouhui-guohuai-hanfu.ts`×2、`checks/engine/_checks-preselect-five.ts`×1）；登记：否
- 文本一致性：一致

### 危迫（hanfu_weipo）

- 韩馥（hanfu） · `hanfu_weipo`（锁定技（locked）；on_used_as_target）
  - 权威描述：锁定技，其他角色使用【杀】或普通锦囊牌指定你为目标后，你将手牌摸至体力上限，然后若此牌结算完毕时你的手牌数减少，你交给使用者一张手牌且此技能失效直到你的下回合开始。
  - 引用：实现 1 处（`src/engine/game-actions/xiahouhui-guohuai-hanfu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-xiahouhui-guohuai-hanfu.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（韩馥）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 节应**（韩馥）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **目标 · 节应**（韩馥）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **机制 · 危迫**（韩馥）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=hanfu
```
