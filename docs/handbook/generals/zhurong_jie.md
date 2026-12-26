---
schema: 3
id: zhurong_jie
name: 界祝融
status: auto-draft
sourceHash: 4ff75726c09d0ca65b3f615b0e671c41936df010aaf0744a48f651db6c8533d3
---

# 界祝融（zhurong_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界祝融（zhurong_jie）
- 定位：直伤 / 群体锦囊
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`4ff75726c09d`
- 同族其他技能组（技能组不同，不合并）：[SP祝融（zhurong_sp）](../generals/zhurong_sp.md)、[谋祝融（zhurong_mou）](../generals/zhurong_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 长标**：「长标」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界祝融（zhurong_jie） | 4 / female / shu | `brawl` | 直伤 / 群体锦囊 | 巨象、烈刃、长标 | auto-draft |

## 技能组与差异

### 巨象（zhurong_juxiang）

- 界祝融（zhurong_jie） · `zhurong_juxiang`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，①【南蛮入侵】对你无效；②当其他角色使用的【南蛮入侵】结算结束后置入弃牌堆时，你获得之。
  - 引用：实现 5 处（`src/engine/game-actions/card-play-tricks.ts`×2、`src/modes/Roguelike/roguelike-campaigns.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-forecast.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/modes/Roguelike/_selfplay-roguelike.ts`×4）；登记：否
- 文本一致性：一致

### 烈刃（zhurong_lierend）

- 界祝融（zhurong_jie） · `zhurong_lierend`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】指定目标后，你可以与目标角色拼点，若你赢，你获得其一张牌；若你没赢，你与其交换拼点的牌
  - 引用：实现 8 处（`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/card-play.ts`×2、`src/engine/game-actions/pindian.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-forecast.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-4b.ts`×3、`checks/engine/_checks-spec-optional-30.ts`×2）；登记：否
- 文本一致性：一致

### 长标（zhurong_changbiao）

- 界祝融（zhurong_jie） · `zhurong_changbiao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以将若干张手牌当一张无距离限制的【杀】使用。若此【杀】对目标角色造成过伤害，你于本阶段结束时摸等量的牌。
  - 引用：实现 7 处（`src/engine/game-actions/card-play-tail.ts`×4、`src/engine/game-actions/skill-use.ts`×1、`src/engine/hand-tendency.ts`×1 等 4 个文件）；AI 13 处（`src/engine/local-ai-play-candidates.ts`×10、`src/engine/ai-forecast.ts`×1、`src/engine/ai-memory.ts`×1 等 4 个文件）；检查 4 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai.ts`×1、`checks/engine/_checks-skills-2.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界祝融）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **机制 · 巨象**（界祝融）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **边界 · 巨象**（界祝融）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 烈刃**（界祝融）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 长标**（界祝融）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 长标**（界祝融）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 长标**（界祝融）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界祝融（zhurong_jie）

- 定位：直伤 / 群体锦囊
- 体力/性别/势力：4 / female / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：巨象（`zhurong_juxiang`）、烈刃（`zhurong_lierend`）、长标（`zhurong_changbiao`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhurong_jie
```
