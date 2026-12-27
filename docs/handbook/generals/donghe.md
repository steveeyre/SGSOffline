---
schema: 3
id: donghe
name: 董和
status: auto-draft
sourceHash: ba1d75448e8b637241cb71d4e3254091788122b4cbc5d0390c21cde05bd2058f
---

# 董和（donghe）

## 形态详情

- 技能组：董和（donghe）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`ba1d75448e8b`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 董和（donghe） | 4 / male / shu | `brawl` | 辅助 / 条件补牌 | 抑盈、抚恤 | auto-draft |

### 董和（donghe）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：抑盈（`donghe_yiying`）、抚恤（`donghe_fuxu`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 抑盈**：「抑盈」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **给牌目标 · 抚恤**：「抚恤」的给牌/分配目标：给谁、给什么、自己至少留几张？

## 技能组与差异

### 抑盈（donghe_yiying）

- 董和（donghe） · `donghe_yiying`（锁定技（locked）；摸牌阶段（on_draw_cards））
  - 权威描述：锁定技，当其他角色于摸牌阶段外获得不少于三张牌后，你选择一项：1.令其本回合每使用一张牌时须弃置一张手牌，否则此牌无效；2.令其将手牌数调整至体力上限
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-hand-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-brawl-hand.ts`×4、`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-guojia-sp.ts`×1）；登记：否
- 文本一致性：一致

### 抚恤（donghe_fuxu）

- 董和（donghe） · `donghe_fuxu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：一名角色的回合结束时，若其未于摸牌阶段外获得牌，你可以与其各摸两张牌；然后你可以交给其一张牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-hand-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-brawl-hand.ts`×6、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（董和）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **机制 · 抑盈**（董和）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 抑盈**（董和）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **边界 · 抑盈**（董和）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 抚恤**（董和）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=donghe
```
