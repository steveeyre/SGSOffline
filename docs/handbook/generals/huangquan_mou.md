---
schema: 3
id: huangquan_mou
name: 谋黄权
status: auto-draft
sourceHash: 4f2d6ff54dbcef21f658c59cbb98ba68a3809aa320cc8f73c95235e65745d8e6
---

# 谋黄权（huangquan_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋黄权（huangquan_mou）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`4f2d6ff54dbc`
- 同族其他技能组（技能组不同，不合并）：[黄权（huangquan）](../generals/huangquan.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 巧对**：「巧对」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **使用时机 · 巧对**：「巧对」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **给牌目标 · 推诚**：「推诚」的给牌/分配目标：给谁、给什么、自己至少留几张？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋黄权（huangquan_mou） | 3 / male / shu | `brawl` | 辅助 / 条件补牌 | 巧对、推诚 | auto-draft |

## 技能组与差异

### 巧对（huangquan_mou_qiaodui）

- 谋黄权（huangquan_mou） · `huangquan_mou_qiaodui`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每回合限一次，当你使用牌指定其他角色为目标/成为其他角色使用牌的目标后，你可以交给一名其他角色至多两张牌，令此牌额外结算一次/无效。
  - 引用：实现 2 处（`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/wutugu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-wutugu.ts`×1、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

### 推诚（huangquan_mou_tuicheng）

- 谋黄权（huangquan_mou） · `huangquan_mou_tuicheng`（锁定技（locked）；弃牌阶段（on_discard））
  - 权威描述：锁定技，当你交给其他角色牌后，该角色选择一项：1.交给你等量张牌（不能为你本回合交给其的牌）；2.令你摸等量张牌。
  - 引用：实现 2 处（`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/wutugu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-wutugu.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋黄权）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 巧对**（谋黄权）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 巧对**（谋黄权）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **边界 · 巧对**（谋黄权）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **机制 · 推诚**（谋黄权）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋黄权（huangquan_mou）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：谋（基武将：黄权（huangquan））
- 技能：巧对（`huangquan_mou_qiaodui`）、推诚（`huangquan_mou_tuicheng`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huangquan_mou
```
