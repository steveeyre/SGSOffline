---
schema: 3
id: liuqi_sp
name: SP刘琦
status: auto-draft
sourceHash: b58df2e61c4ad3056f001e246a3721ce9ab3008a2c96145a0cce876c9826615d
---

# SP刘琦（liuqi_sp）

## 形态详情

- 技能组：SP刘琦（liuqi_sp）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：11（变体（SP））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`b58df2e61c4a`
- 同族其他技能组（技能组不同，不合并）：[刘琦（liuqi）](../generals/liuqi.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP刘琦（liuqi_sp） | 3 / male / qun | `brawl` | 控制 / 减少手牌 | 问计、屯江 | auto-draft |

### SP刘琦（liuqi_sp）

- 定位：控制 / 减少手牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：SP（基武将：刘琦（liuqi））
- 技能：问计（`liuqi_sp_wenji`）、屯江（`liuqi_sp_tunjiang`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 问计**：「问计」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **转化优先级 · 问计**：「问计」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **转化优先级 · 屯江**：「屯江」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **代价取舍 · 屯江**：「屯江」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 技能组与差异

### 问计（liuqi_sp_wenji）

- SP刘琦（liuqi_sp） · `liuqi_sp_wenji`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令一名其他角色交给你一张牌，然后你选择一项：1.你视为使用一张对你造成过伤害的基本牌或普通锦囊牌；2.其不计入距离和座次的计算，不能使用牌且不能成为任何牌的目标，直到回合结束。
  - 引用：实现 2 处（`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/liuqi-sp-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 12 处（`checks/engine/_checks-liuqi-sp.ts`×9、`checks/engine/_checks-preselect-four.ts`×2、`checks/engine/_checks-zhangfei-sp.ts`×1）；登记：否
- 文本一致性：一致

### 屯江（liuqi_sp_tunjiang）

- SP刘琦（liuqi_sp） · `liuqi_sp_tunjiang`（锁定技（locked）；回合结束时（on_turn_end））
  - 权威描述：锁定技，回合结束时，你弃置“问计”牌；当你手牌中有“问计”牌时，你视为拥有来源角色的技能。
  - 引用：实现 5 处（`src/engine/skill-state.ts`×4、`src/engine/game-actions/liuqi-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-liuqi-sp.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP刘琦）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 问计**（SP刘琦）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 问计**（SP刘琦）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 问计**（SP刘琦）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 问计**（SP刘琦）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **机制 · 屯江**（SP刘琦）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 屯江**（SP刘琦）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 屯江**（SP刘琦）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liuqi_sp
```
