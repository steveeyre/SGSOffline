---
schema: 3
id: yangxiu
name: 杨修
status: auto-draft
sourceHash: 7cbe5852c6a066af876197429bc3f9b49a70801d864a8571130f5cc1db7dea32
---

# 杨修（yangxiu）

## 形态详情

- 技能组：杨修（yangxiu）
- 定位：辅助 / 控制
- 合并形态数：1
- 审校优先级：4
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`7cbe5852c6a0`
- 同族其他技能组（技能组不同，不合并）：[族杨修（yangxiu_zu）](../generals/yangxiu_zu.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 杨修（yangxiu） | 3 / male / wei | `brawl` | 辅助 / 控制 | 啖酪、鸡肋 | auto-draft |

### 杨修（yangxiu）

- 定位：辅助 / 控制
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：啖酪（`yangxiu_danlao`）、鸡肋（`yangxiu_jilei`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 啖酪**：「啖酪」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **卖血安全线 · 鸡肋**：「鸡肋」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 鸡肋**：「鸡肋」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 技能组与差异

### 啖酪（yangxiu_danlao）

- 杨修（yangxiu） · `yangxiu_danlao`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为【杀】或普通锦囊牌的目标后，若你不是此牌的唯一目标，你可以摸一张牌，令此牌对你无效。
  - 引用：实现 2 处（`src/engine/game-actions/respond.ts`×1、`src/engine/game-actions/yangxiu-yanbaihu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-4.ts`×3）；登记：否
- 文本一致性：一致

### 鸡肋（yangxiu_jilei）

- 杨修（yangxiu） · `yangxiu_jilei`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，你可以声明一种牌的类别，令伤害来源不能使用、打出或弃置你声明的此类手牌直到该角色的下个回合开始。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/yangxiu-yanbaihu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-4.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（杨修）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 啖酪**（杨修）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **边界 · 啖酪**（杨修）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 鸡肋**（杨修）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 鸡肋**（杨修）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yangxiu
```
