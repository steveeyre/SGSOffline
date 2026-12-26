---
schema: 3
id: xizheng
name: 郤正
status: auto-draft
sourceHash: 7a46b0733f7167971ceaf98b55cb74a87dbc9c3e78554d513693a3b51f4bd4b7
---

# 郤正（xizheng）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：郤正（xizheng）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`7a46b0733f71`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 耽意**：「耽意」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **发动时机 · 文灿**：「文灿」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 文灿**：「文灿」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 郤正（xizheng） | 3 / male / shu | `brawl` | 牌差 / 多摸牌 | 耽意、文灿 | auto-draft |

## 技能组与差异

### 耽意（xizheng_danyi）

- 郤正（xizheng） · `xizheng_danyi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用牌指定目标后，若此牌与你使用的上一张牌有相同的目标，你可以摸X张牌（X为相同的目标数）。
  - 引用：实现 4 处（`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-response.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-4.ts`×3、`checks/engine/_legal-check.ts`×1）；登记：否
- 文本一致性：一致

### 文灿（xizheng_wenkan）

- 郤正（xizheng） · `xizheng_wenkan`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令至多两名体力值不同的其他角色依次选择一项：1.弃置两张花色不同的牌；2.令你本回合对其使用牌无距离与次数限制。
  - 引用：实现 9 处（`src/engine/game-actions/skill-resolve.ts`×4、`src/engine/game-actions/skill-asks.ts`×2、`src/engine/activation-preselect.ts`×1 等 5 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×3、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 13 处（`checks/engine/_checks-skills-4.ts`×6、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_legal-check.ts`×2 等 5 个文件）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（郤正）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 耽意**（郤正）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 文灿**（郤正）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 文灿**（郤正）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 文灿**（郤正）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 文灿**（郤正）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 文灿**（郤正）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 郤正（xizheng）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：耽意（`xizheng_danyi`）、文灿（`xizheng_wenkan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xizheng
```
