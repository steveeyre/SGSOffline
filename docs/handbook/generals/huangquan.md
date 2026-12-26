---
schema: 3
id: huangquan
name: 黄权
status: auto-draft
sourceHash: 3f81a41bb6bfacbe88beeab94d9d803a401065c00d4eb0bce16752be21094afc
---

# 黄权（huangquan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：黄权（huangquan）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：11（无检查引用：点虎）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`3f81a41bb6bf`
- 同族其他技能组（技能组不同，不合并）：[谋黄权（huangquan_mou）](../generals/huangquan_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 点虎**：「点虎」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **发动时机 · 谏计**：「谏计」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 谏计**：「谏计」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 黄权（huangquan） | 3 / male / shu | `balance`、`balance_ext`、`brawl` | 辅助 / 条件补牌 | 点虎、谏计 | auto-draft |

## 技能组与差异

### 点虎（huangquan_dianhu）

- 黄权（huangquan） · `huangquan_dianhu`（锁定技（locked）；on_damage_dealt）
  - 权威描述：锁定技，游戏开始前，你令一名敌方角色获得“筹进”标记。每回合限两次，己方角色对拥有“筹进”标记的角色造成伤害后摸一张牌。
  - 引用：实现 2 处（`src/engine/game-actions/huangquan-skills.ts`×1、`src/engine/turn-start-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 谏计（huangquan_jianji）

- 黄权（huangquan） · `huangquan_jianji`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令一名其他角色摸一张牌，然后其可以使用该牌。
  - 引用：实现 9 处（`src/engine/game-actions/skill-use.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm-cases.ts`×1 等 5 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-spec-optional-22.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（黄权）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **机制 · 点虎**（黄权）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 点虎**（黄权）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 谏计**（黄权）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 谏计**（黄权）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 黄权（huangquan）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / shu
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：无
- 技能：点虎（`huangquan_dianhu`）、谏计（`huangquan_jianji`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huangquan
```
