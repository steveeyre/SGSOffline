---
schema: 3
id: zhenghun
name: 郑浑
status: auto-draft
sourceHash: c203e44661cbb59dcb255f1bf0dd7c031f49fb94999ebed314019fe82a2d2252
---

# 郑浑（zhenghun）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：郑浑（zhenghun）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：8
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`c203e44661cb`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 强峙**：「强峙」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 强峙**：「强峙」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **卖血安全线 · 辟田**：「辟田」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 辟田**：「辟田」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 郑浑（zhenghun） | 3 / male / wei | `brawl` | 控制 / 减少手牌 | 强峙、辟田 | auto-draft |

## 技能组与差异

### 强峙（zhenghun_qiangzhi）

- 郑浑（zhenghun） · `zhenghun_qiangzhi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置你与一名其他角色的共计三张牌。若其中一名角色因此失去三张牌，其对另一名角色造成1点伤害。
  - 引用：实现 4 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/general-meta.ts`×1、`src/engine/skill-state.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-skills-1b.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai-b.ts`×1 等 4 个文件）；登记：是
- 文本一致性：一致

### 辟田（zhenghun_pitian）

- 郑浑（zhenghun） · `zhenghun_pitian`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：①当你的牌因弃置而置入弃牌堆时，或当你受到伤害后，你的手牌上限+1；②结束阶段，若你的手牌数小于手牌上限，你可以将手牌摸至手牌上限（至多摸五张），然后失去因此技能获得的手牌上限加值。
  - 引用：实现 6 处（`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/game-actions/responses/control.ts`×1、`src/engine/game-actions/zhenghun-skills.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-core.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（郑浑）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 强峙**（郑浑）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 强峙**（郑浑）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 强峙**（郑浑）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 辟田**（郑浑）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 辟田**（郑浑）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 辟田**（郑浑）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 郑浑（zhenghun）

- 定位：控制 / 减少手牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 副标签：直伤/技能直伤、额外摸牌
- 技能：强峙（`zhenghun_qiangzhi`）、辟田（`zhenghun_pitian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhenghun
```
