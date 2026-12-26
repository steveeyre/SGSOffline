---
schema: 3
id: zhangxiu
name: 张绣
status: auto-draft
sourceHash: 39f71314fc88ceb8ffa2bbc8737182bd8d5af071e2b6587e0f241f9fea4bc9c3
---

# 张绣（zhangxiu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：张绣（zhangxiu）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：6
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`39f71314fc88`
- 同族其他技能组（技能组不同，不合并）：[谋张绣（zhangxiu_mou）](../generals/zhangxiu_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 雄乱**：「雄乱」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **发动时机 · 雄乱**：「雄乱」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **给牌目标 · 从谏**：「从谏」的给牌/分配目标：给谁、给什么、自己至少留几张？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张绣（zhangxiu） | 4 / male / qun | `brawl` | 直伤 / 技能直伤 | 雄乱、从谏 | auto-draft |

## 技能组与差异

### 雄乱（zhangxiu_xiongluan）

- 张绣（zhangxiu） · `zhangxiu_xiongluan`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可以废除你的判定区和装备区并选择一名其他角色，然后本回合：你对其使用牌无距离和次数限制、其不能使用或打出手牌。
  - 引用：实现 5 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-engine-rules.ts`×1、`checks/engine/_limited-offer-check.ts`×1）；登记：否
- 文本一致性：一致

### 从谏（zhangxiu_congjian）

- 张绣（zhangxiu） · `zhangxiu_congjian`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为目标数大于1的普通锦囊牌的目标时，你可以交给一名其他目标角色一张牌。若你给出的牌为装备牌，则你摸两张牌，否则你摸一张牌。
  - 引用：实现 7 处（`src/engine/game-actions/skill-core.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm-cases.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-otherwise.ts`×4）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张绣）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 雄乱**（张绣）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 雄乱**（张绣）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 雄乱**（张绣）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **结算 · 雄乱**（张绣）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **目标 · 雄乱**（张绣）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 从谏**（张绣）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 张绣（zhangxiu）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：雄乱（`zhangxiu_xiongluan`）、从谏（`zhangxiu_congjian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangxiu
```
