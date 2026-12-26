---
schema: 3
id: maliang
name: 马良
status: auto-draft
sourceHash: 51a796d639bf30f065f0503cc3ab8c45e05010174101c1233ca6280c6bd4ad2f
---

# 马良（maliang）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：马良（maliang）
- 定位：辅助 / 主动补牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`51a796d639bf`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 自书**：「自书」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **给牌目标 · 应援**：「应援」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **使用时机 · 应援**：「应援」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 马良（maliang） | 3 / male / shu | `brawl` | 辅助 / 主动补牌 | 自书、应援 | auto-draft |

## 技能组与差异

### 自书（maliang_zishu）

- 马良（maliang） · `maliang_zishu`（锁定技（locked）；回合结束时（on_turn_end））
  - 权威描述：锁定技，①其他角色的结束阶段结束时，你将本回合获得的牌置入弃牌堆；②你的回合内，当你不是因此技能获得牌时，你摸一张牌。
  - 引用：实现 8 处（`src/engine/general-meta.ts`×6、`src/engine/game-actions/respond-batch.ts`×1、`src/engine/turn-end-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：一致

### 应援（maliang_yingyuan）

- 马良（maliang） · `maliang_yingyuan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你于回合内使用牌结算结束置入弃牌堆时，你可以将之交给一名其他角色（每种牌名的牌每回合限一次）。
  - 引用：实现 3 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/game-actions/respond.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-20.ts`×1、`checks/engine/_checks-skills-3.ts`×1、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（马良）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **机制 · 自书**（马良）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 应援**（马良）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 应援**（马良）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 马良（maliang）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：自书（`maliang_zishu`）、应援（`maliang_yingyuan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=maliang
```
