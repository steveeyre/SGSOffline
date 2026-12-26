---
schema: 3
id: diaochan
name: 貂蝉 / 界貂蝉
status: auto-draft
sourceHash: 328b7288b1ae2b61bbe26616ff968c495e50e39d07fd801cc833e5f5c8b40528
---

# 貂蝉 / 界貂蝉（diaochan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：貂蝉（diaochan）、界貂蝉（diaochan_jie）
- 定位：直伤 / 决斗
- 合并形态数：2
- 审校优先级：7（变体（界））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`328b7288b1ae`
- 同族其他技能组（技能组不同，不合并）：[SP貂蝉（diaochan_sp）](../generals/diaochan_sp.md)、[神貂蝉（diaochan_shen）](../generals/diaochan_shen.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「闭月」上的文本/数值不同（涉及 貂蝉、界貂蝉）：哪些操作可共用、哪些必须按形态分开？
- [ ] **转化优先级 · 离间**：「离间」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 离间**：「离间」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 闭月**：「闭月」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 貂蝉（diaochan） | 3 / female / qun | `classic2013`、`balance`、`balance_ext` | 直伤 / 决斗 | 离间、闭月 | auto-draft |
| 界貂蝉（diaochan_jie） | 3 / female / qun | `brawl` | 直伤 / 决斗 | 巧计、闭月 | auto-draft |

## 技能组与差异

### 离间（diaochan_lijian）

- 貂蝉（diaochan） · `diaochan_lijian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置一张牌，依次选择两名男性角色，视为后者对前者使用一张【决斗】（此【决斗】可被【无懈可击】响应）。
  - 引用：实现 7 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/game-actions/options.ts`×1、`src/engine/general-meta.ts`×1 等 4 个文件）；AI 6 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×2）；检查 8 处（`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-skills-2b.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2）；登记：否
- 文本一致性：一致

### 闭月（diaochan_biyue）

- 貂蝉（diaochan） · `diaochan_biyue`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以摸一张牌。
  - 引用：实现 5 处（`src/engine/turn-finish.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 12 处（`checks/engine/_checks-skills-1.ts`×4、`checks/engine/_rule-reconcile-check.ts`×3、`checks/engine/_checks-skills-10.ts`×2 等 6 个文件）；登记：否
- 界貂蝉（diaochan_jie） · `diaochan_jie_biyue`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，若你有手牌，则你可以摸一张牌，否则你可以摸两张牌。
  - 引用：实现 6 处（`src/engine/turn-finish.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 13 处（`checks/engine/_checks-skills-1.ts`×4、`checks/engine/_rule-reconcile-check.ts`×3、`checks/engine/_checks-skills-10.ts`×2 等 6 个文件）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 巧计（diaochan_qiaoji）

- 界貂蝉（diaochan_jie） · `diaochan_jie_qiaoji`（锁定技（locked）；on_game_start）
  - 权威描述：锁定技，游戏开始时，你从以下两个技能中选择一个获得：离间、离魂。
  - 引用：实现 6 处（`src/engine/game-actions/setup.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/options.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-skills-2b.ts`×5、`checks/engine/_legal-check.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（貂蝉、界貂蝉）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 离间**（貂蝉）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 离间**（貂蝉）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 离间**（貂蝉）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 离间**（貂蝉）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 闭月**（貂蝉、界貂蝉）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **机制 · 巧计**（界貂蝉）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 貂蝉（diaochan）

- 定位：直伤 / 决斗
- 体力/性别/势力：3 / female / qun
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：离间（`diaochan_lijian`）、闭月（`diaochan_biyue`）

### 界貂蝉（diaochan_jie）

- 定位：直伤 / 决斗
- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：界（基武将：貂蝉（diaochan））
- 技能：巧计（`diaochan_jie_qiaoji`）、闭月（`diaochan_jie_biyue`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=diaochan
```
