---
schema: 3
id: tianfeng_shi
name: 势田丰
status: auto-draft
sourceHash: 81da24b8e26cfb5919b263b2114b865f685f2da14efed327fae8c656474f82da
---

# 势田丰（tianfeng_shi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：势田丰（tianfeng_shi）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：13（变体（势）；长文本技能：死谏）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`81da24b8e26c`
- 同族其他技能组（技能组不同，不合并）：[田丰（tianfeng）](../generals/tianfeng.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 刚鲠**：「刚鲠」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **发动时机 · 刚鲠**：「刚鲠」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **卖血安全线 · 死谏**：「死谏」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 死谏**：「死谏」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 势田丰（tianfeng_shi） | 3 / male / qun | `brawl` | 辅助 / 条件补牌 | 刚鲠、死谏 | auto-draft |

## 技能组与差异

### 刚鲠（tianfeng_shi_ganggeng）

- 势田丰（tianfeng_shi） · `tianfeng_shi_ganggeng`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以将至少两张手牌交给一名其他角色。回合结束时，若其手牌数：为全场最多，你摸一张牌；不为全场最多，你弃置其区域里的一张牌。
  - 引用：实现 3 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/skill-state.ts`×1）；AI 3 处（`src/engine/local-ai-play-tail.ts`×2、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_checks-skills-1b.ts`×1）；登记：是
- 文本一致性：一致

### 死谏（tianfeng_shi_sijian）

- 势田丰（tianfeng_shi） · `tianfeng_shi_sijian`（被动技（passive）；濒死时（on_dying））
  - 权威描述：每回合限两次，当你失去最后一张手牌后，或者当你进入濒死状态时，你可以选择一项：1.选择一名其他角色，其使用下一张牌后需弃置一张牌。2.令当前回合角色摸两张牌。若此时没有角色处于濒死状态，你可以“背水”：失去X点体力（X为此技能发动过背水的次数）。
  - 引用：实现 9 处（`src/engine/general-meta.ts`×4、`src/engine/game-actions/base.ts`×3、`src/engine/game-actions/options.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-skills-32.ts`×4、`checks/engine/_checks-skills-4.ts`×4、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（势田丰）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 刚鲠**（势田丰）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 刚鲠**（势田丰）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 刚鲠**（势田丰）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 死谏**（势田丰）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 死谏**（势田丰）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 死谏**（势田丰）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 势田丰（tianfeng_shi）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：势（基武将：田丰（tianfeng））
- 副标签：牌差/拆牌、牌差/爆发式牌差
- 技能：刚鲠（`tianfeng_shi_ganggeng`）、死谏（`tianfeng_shi_sijian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=tianfeng_shi
```
