---
schema: 3
id: cangci
name: 仓慈
status: auto-draft
sourceHash: 25622dd1b7b922ee44a36efaf077e646cc198f471ee3a68f93b889c8d711c9a6
---

# 仓慈（cangci）

## 形态详情

- 技能组：仓慈（cangci）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：8
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`25622dd1b7b9`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 仓慈（cangci） | 3 / male / wei | `brawl` | 控制 / 减少手牌 | 抑挫、清约 | auto-draft |

### 仓慈（cangci）

- 定位：控制 / 减少手牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：抑挫（`cangci_yicuo`）、清约（`cangci_qingyue`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 抑挫**：「抑挫」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **代价取舍 · 抑挫**：「抑挫」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **卖血安全线 · 清约**：「清约」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **使用时机 · 清约**：「清约」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 技能组与差异

### 抑挫（cangci_yicuo）

- 仓慈（cangci） · `cangci_yicuo`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：每回合限一次，当其他角色于摸牌阶段外获得牌后，若其手牌数因此超过你，你可以选择一项：1.弃置一张牌，令其弃置两张牌；2.获得其一张牌
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-hand-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-brawl-hand.ts`×9、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 清约（cangci_qingyue）

- 仓慈（cangci） · `cangci_qingyue`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：每回合限一次，当你受到伤害时，若伤害来源的手牌数大于你，你可以摸一张牌并弃置两张牌，防止此伤害
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-brawl-damage.ts`×5、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（仓慈）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 抑挫**（仓慈）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **次数 · 抑挫**（仓慈）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 抑挫**（仓慈）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 清约**（仓慈）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 清约**（仓慈）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 清约**（仓慈）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **边界 · 清约**（仓慈）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=cangci
```
