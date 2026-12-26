---
schema: 3
id: xushao
name: 许劭 / 界许劭
status: auto-draft
sourceHash: 51f3e3660462255c3718de493d3a24eb9064ecaaf7637927ab1d50f9773f7a85
---

# 许劭 / 界许劭（xushao）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：许劭（xushao）、界许劭（xushao_jie）
- 定位：特殊
- 合并形态数：2
- 审校优先级：15（特殊/未分类流派；变体（界））
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`51f3e3660462`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：许劭 的定位是「特殊」，通用模板无法推断核心循环与首选打法：请说明主要职责、强势回合、最怕的应对。
- [ ] **定位与运行逻辑**：界许劭 的定位是「特殊」，通用模板无法推断核心循环与首选打法：请说明主要职责、强势回合、最怕的应对。
- [ ] **形态差异**：同组形态在「评荐」上的文本/数值不同（涉及 界许劭、许劭）：哪些操作可共用、哪些必须按形态分开？
- [ ] **卖血安全线 · 评荐**：「评荐」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 评荐**：「评荐」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 许劭（xushao） | 4 / male / qun | `brawl` | 特殊 | 评荐 | auto-draft |
| 界许劭（xushao_jie） | 3 / male / qun | `brawl` | 特殊 | 盈门、评鉴 | auto-draft |

## 技能组与差异

### 评荐（xushao_pingjian）

- 界许劭（xushao_jie） · `xushao_jie_pingjian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以于对应时机发动“访客”的一个锁定技或无类型标签技能，然后你选择一项：1.移去该“访客”并摸一张牌；2.移去另一张“访客”。
  - 引用：实现 16 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/game-actions/xushao-skills.ts`×4、`src/engine/game-actions/card-play-tail.ts`×3 等 8 个文件）；AI 7 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×2、`src/engine/ai-skill-option.ts`×1）；检查 19 处（`checks/engine/_checks-skills-2b.ts`×7、`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-skills-3b.ts`×2 等 8 个文件）；登记：否
- 许劭（xushao） · `xushao_pingjian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，或结束阶段，或当你受到伤害后，你可以从对应时机的技能池中随机抽取三个技能，然后你选择并获得其中一个技能直到时机结束或你发动完此技能或你再次发动“评荐”（每个技能限获得一次）。
  - 引用：实现 11 处（`src/engine/game-actions/card-play-tail.ts`×3、`src/engine/game-actions/xushao-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 7 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-spec-optional-20.ts`×2、`checks/engine/_checks-skills-2.ts`×1 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 盈门（xushao_yingmen）

- 界许劭（xushao_jie） · `xushao_jie_yingmen`（锁定技（locked）；on_game_start）
  - 权威描述：锁定技，游戏开始时，你将剩余武将牌堆中随机四张武将牌置于你的武将牌上，称为“访客”，回合开始时，你将“访客”牌补至四张。
  - 引用：实现 1 处（`src/engine/game-actions/setup.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（许劭、界许劭）：机制特殊，先逐技能确认发动条件、代价与联动，再用探针/复盘固定规则。
- **时机 · 评荐**（许劭）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 评荐**（许劭）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 盈门**（界许劭）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 评鉴**（界许劭）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 许劭（xushao）

- 定位：特殊
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：评荐（`xushao_pingjian`）

### 界许劭（xushao_jie）

- 定位：特殊
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：界（基武将：许劭（xushao））
- 技能：盈门（`xushao_jie_yingmen`）、评鉴（`xushao_jie_pingjian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xushao
```
