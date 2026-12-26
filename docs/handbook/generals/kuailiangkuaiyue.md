---
schema: 3
id: kuailiangkuaiyue
name: 蒯良蒯越
status: auto-draft
sourceHash: cc67bdf76fb43956c3aba36f86ab5d2c6f6a653966549c1eecce456813694c1d
---

# 蒯良蒯越（kuailiangkuaiyue）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：蒯良蒯越（kuailiangkuaiyue）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`cc67bdf76fb4`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 荐降**：「荐降」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **发动时机 · 审时**：「审时」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 审时**：「审时」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 蒯良蒯越（kuailiangkuaiyue） | 3 / male / qun | `brawl` | 辅助 / 条件补牌 | 荐降、审时 | auto-draft |

## 技能组与差异

### 荐降（kuailiang_jiandjiang）

- 蒯良蒯越（kuailiangkuaiyue） · `kuailiang_jiandjiang`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为其他角色使用牌的目标后，你可以令全场手牌数最少的一名角色摸一张牌。
  - 引用：实现 5 处（`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-1b.ts`×1）；登记：否
- 文本一致性：一致

### 审时（kuailiang_shenshi）

- 蒯良蒯越（kuailiangkuaiyue） · `kuailiang_shenshi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：转换技，出牌阶段限一次，阳：你令任意名角色各将手牌摸至5-X张（X为所选角色数）；阴：你弃置任意名角色的各一张牌，然后对其中手牌数唯一最多的角色造成1点伤害。
  - 引用：实现 3 处（`src/engine/game-actions/zhanghe-xing-skills.ts`×2、`src/engine/conversion-skill.ts`×1）；AI 11 处（`src/engine/local-ai-play-tail.ts`×10、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-engine-rules.ts`×6、`checks/engine/_checks-skills-4.ts`×3）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（蒯良蒯越）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 荐降**（蒯良蒯越）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 审时**（蒯良蒯越）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 审时**（蒯良蒯越）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 审时**（蒯良蒯越）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 蒯良蒯越（kuailiangkuaiyue）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 副标签：直伤/技能直伤、额外摸牌
- 技能：荐降（`kuailiang_jiandjiang`）、审时（`kuailiang_shenshi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=kuailiangkuaiyue
```
