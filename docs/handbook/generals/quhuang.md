---
schema: 3
id: quhuang
name: 屈晃
status: auto-draft
sourceHash: a1716760d6b69b153ab0d8c48c06852a4645090a615569320659aaed5c515bc7
---

# 屈晃（quhuang）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：屈晃（quhuang）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`a1716760d6b6`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 切谏**：「切谏」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 切谏**：「切谏」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 屈晃（quhuang） | 3 / male / wu | `brawl` | 控制 / 影响手牌 | 切谏、泥首 | auto-draft |

## 技能组与差异

### 切谏（quhuang_qiejian）

- 屈晃（quhuang） · `quhuang_qiejian`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当一名角色失去最后的手牌后，你可以与其各摸一张牌，然后你选择一项：1.弃置你或其场上一张牌；2.你本轮不能对其发动此技能。
  - 引用：实现 4 处（`src/engine/game-actions/skill-core.ts`×3、`src/engine/game-actions/responses/control.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-19.ts`×2、`checks/engine/_checks-zero-assert.ts`×2）；登记：否
- 文本一致性：一致

### 泥首（quhuang_nishou）

- 屈晃（quhuang） · `quhuang_nishou`（锁定技（locked）；on_lose_equip）
  - 权威描述：锁定技，当你装备区里的牌进入弃牌堆后，你选择一项：1.将此牌当【闪电】使用；2.于本阶段结束时与一名全场手牌数最少的角色交换手牌且本阶段你不能再发动此项效果。
  - 引用：实现 4 处（`src/engine/game-actions/quhuang-skills.ts`×3、`src/engine/game-actions/responses/control.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_checks-skills-2.ts`×2、`checks/engine/_checks-core.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（屈晃）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 切谏**（屈晃）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 切谏**（屈晃）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · 泥首**（屈晃）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 屈晃（quhuang）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：无
- 副标签：牌差/破坏手牌
- 技能：切谏（`quhuang_qiejian`）、泥首（`quhuang_nishou`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=quhuang
```
