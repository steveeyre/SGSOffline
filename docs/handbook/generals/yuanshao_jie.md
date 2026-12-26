---
schema: 3
id: yuanshao_jie
name: 界袁绍
status: auto-draft
sourceHash: b0b072b9981e3d6e42154e6fc6e707e457f6fdc59d9eeb5b1a9e1054c7e0cba4
---

# 界袁绍（yuanshao_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界袁绍（yuanshao_jie）
- 定位：直伤 / 群体锦囊
- 合并形态数：1
- 审校优先级：15（变体（界）；主公技模式差异）
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`b0b072b9981e`
- 同族其他技能组（技能组不同，不合并）：[SP袁绍（yuanshao_sp）](../generals/yuanshao_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 乱击**：「乱击」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界袁绍（yuanshao_jie） | 4 / male / qun | `brawl` | 直伤 / 群体锦囊 | 乱击、血裔 | auto-draft |

## 技能组与差异

### 乱击（yuanshao_luanji）

- 界袁绍（yuanshao_jie） · `yuanshao_jie_luanji`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：①出牌阶段，你可以将两张花色相同的手牌当一张【万箭齐发】使用；②你使用【万箭齐发】时，可以少选择一个目标。
  - 引用：实现 1 处（`src/engine/game-actions/laiyinger-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-state.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 血裔（yuanshao_xueyi）

- 界袁绍（yuanshao_jie） · `yuanshao_jie_xueyi`（锁定技（locked）；摸牌阶段（on_draw_cards）；主公技）
  - 权威描述：主公技，锁定技，每有一个其他群势力角色，你的手牌上限便+2。
  - 引用：实现 1 处（`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-state.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界袁绍）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 乱击**（界袁绍）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **留牌 · 乱击**（界袁绍）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 血裔**（界袁绍）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 血裔**（界袁绍）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **模式 · 血裔**（界袁绍）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界袁绍（yuanshao_jie）

- 定位：直伤 / 群体锦囊
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：乱击（`yuanshao_jie_luanji`）、血裔（`yuanshao_jie_xueyi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yuanshao_jie
```
