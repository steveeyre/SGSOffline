---
schema: 3
id: jiangwei_sp
name: SP姜维
status: auto-draft
sourceHash: 5908062e7fb009bbe49735facd3894482f2787f52d90a9b9651cd4bc20706302
---

# SP姜维（jiangwei_sp）

## 形态详情

- 技能组：SP姜维（jiangwei_sp）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：9（变体（SP））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`5908062e7fb0`
- 同族其他技能组（技能组不同，不合并）：[姜维 / 界姜维（jiangwei）](../generals/jiangwei&jiangwei_jie.md)、[谋姜维（jiangwei_mou）](../generals/jiangwei_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP姜维（jiangwei_sp） | 4 / male / shu | `brawl` | 菜刀 / 多刀 | 幽复、暗计 | auto-draft |

### SP姜维（jiangwei_sp）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：SP（基武将：姜维（jiangwei））
- 技能：幽复（`jiangwei_sp_youfu`）、暗计（`jiangwei_sp_anji`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 幽复**：「幽复」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **使用时机 · 暗计**：「暗计」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 技能组与差异

### 幽复（jiangwei_sp_youfu）

- SP姜维（jiangwei_sp） · `jiangwei_sp_youfu`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以令两名角色依次对对方发动“挑衅”，结束阶段，你获得以此法使用和弃置的牌。
  - 引用：实现 1 处（`src/engine/game-actions/jiangwei-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

### 暗计（jiangwei_sp_anji）

- SP姜维（jiangwei_sp） · `jiangwei_sp_anji`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你每回合首次受到无色牌或非游戏牌造成的伤害时，防止此伤害。
  - 引用：实现 1 处（`src/engine/game-actions/jiangwei-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP姜维）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 幽复**（SP姜维）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 幽复**（SP姜维）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 暗计**（SP姜维）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 暗计**（SP姜维）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **边界 · 暗计**（SP姜维）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=jiangwei_sp
```
