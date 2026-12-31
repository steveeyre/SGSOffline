---
schema: 3
id: sima_hui
name: 司马徽
status: auto-draft
sourceHash: ea9614708e59b5f8336b6b69ec4ffb9a8d066a5eabb8c500889f4565a30a4269
---

# 司马徽（sima_hui）

## 形态详情

- 技能组：司马徽（sima_hui）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：8（长文本技能：隐士）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`ea9614708e59`

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：荐才（`sima_hui_jiancai`）、隐士（`sima_hui_yinshi`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：司马徽 的子流派是「特殊辅助」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **给牌目标 · 隐士**：「隐士」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **卖血安全线 · 隐士**：「隐士」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 技能组与差异

### 荐才（sima_hui_jiancai）

- 司马徽（sima_hui） · `sima_hui_jiancai`（被动技（passive）；on_game_start）
  - 权威描述：游戏开始时，你令一名角色获得技能“火计”（一回合限2次），然后令一名角色获得“连环”（一回合限2次）
  - 引用：实现 1 处（`src/engine/game-actions/sima-hui-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-sima-hui.ts`×2）；登记：否
- 文本一致性：一致

### 隐士（sima_hui_yinshi）

- 司马徽（sima_hui） · `sima_hui_yinshi`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：①当一名角色受到属性伤害时，若其处于连环状态且是此次伤害传导的起点，你可观看牌堆顶的X张牌并分配给任意角色（X为横置的角色数量）；②锁定技，当你受到属性伤害或锦囊牌造成的伤害时，若你未拥有技能“火计”和“连环”，你防止此伤害
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/sima-hui-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-sima-hui.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（司马徽）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 荐才**（司马徽）：触发时机 on_game_start：确认触发条件与是否值得发动，别错过响应窗口。
- **机制 · 隐士**（司马徽）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **联动 · 隐士**（司马徽）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **边界 · 隐士**（司马徽）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sima_hui
```
