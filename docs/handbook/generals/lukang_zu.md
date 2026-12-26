---
schema: 3
id: lukang_zu
name: 族陆康
status: auto-draft
sourceHash: a68ac50a7f325cc8637c9bd57f0990cceadb5aa82e72314d80e4efe21d0ef66a
---

# 族陆康（lukang_zu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：族陆康（lukang_zu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：11（变体（族））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`a68ac50a7f32`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 修备**：「修备」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **发动时机 · 孤城**：「孤城」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 孤城**：「孤城」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 泽烈**：「泽烈」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族陆康（lukang_zu） | 4 / male / wu | `brawl` | 牌差 / 多摸牌 | 修备、孤城、泽烈 | auto-draft |

## 技能组与差异

### 修备（lukang_zu_xiubei）

- 族陆康（lukang_zu） · `lukang_zu_xiubei`（锁定技（locked）；出牌阶段（主动）（active））
  - 权威描述：锁定技，你参与的拼点中，拼点双方若装备区有牌，须用其装备区里的牌拼点。然后若你没赢，你从牌堆中获得与你拼点牌颜色相同的基本牌与装备牌各一张。
  - 引用：实现 10 处（`src/engine/game-actions/pindian.ts`×6、`src/engine/game-actions/guanhai-skills.ts`×2、`src/engine/game-actions/stage-impls.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/repo/_media-check.ts`×2）；登记：否
- 文本一致性：一致

### 孤城（lukang_zu_gucheng）

- 族陆康（lukang_zu） · `lukang_zu_gucheng`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以与一名其他角色依次拼点，直到你没赢，然后你摸X张牌（X为本阶段你拼点的次数）。若X为1，你弃置其一张牌，然后本回合你使用【杀】不计入次数限制。
  - 引用：实现 7 处（`src/engine/game-actions/pindian.ts`×2、`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/activation-preselect.ts`×1 等 5 个文件）；AI 6 处（`src/engine/local-ai-play.ts`×4、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-skills-4b.ts`×5、`checks/engine/_checks-ai-b.ts`×2、`checks/engine/_checks-phase-limit-95.ts`×2 等 5 个文件）；登记：是
- 文本一致性：一致

### 泽烈（lu_zu_zelie）

- 族陆康（lukang_zu） · `lu_zu_zelie`（被动技（passive）；on_lose_equip）
  - 权威描述：当同族角色失去其场上最后一张牌后，你可以令一名角色本回合下一次摸牌/弃牌后，其再摸一张牌/弃一张牌。
  - 引用：实现 2 处（`src/engine/game-actions/responses/card-advantage.ts`×1、`src/engine/game-actions/skill-core.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-28.ts`×2、`checks/engine/_checks-zero-assert.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族陆康）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 修备**（族陆康）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 孤城**（族陆康）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 孤城**（族陆康）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 孤城**（族陆康）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 泽烈**（族陆康）：触发时机 on_lose_equip：确认触发条件与是否值得发动，别错过响应窗口。
- **复用 · 泽烈**（族陆康）：与 族陆郁生、族陆景 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 族陆康（lukang_zu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 副标签：菜刀/多刀
- 技能：修备（`lukang_zu_xiubei`）、孤城（`lukang_zu_gucheng`）、泽烈（`lu_zu_zelie`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lukang_zu
```
