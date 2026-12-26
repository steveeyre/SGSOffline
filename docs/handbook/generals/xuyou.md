---
schema: 3
id: xuyou
name: 许攸
status: auto-draft
sourceHash: 4e8cad154d2a6365fbbcade9890d783bfb2fa049b945c92cdcbaadf6ba2b1df5
---

# 许攸（xuyou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：许攸（xuyou）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：11（无检查引用：寸目）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`4e8cad154d2a`
- 同族其他技能组（技能组不同，不合并）：[SP许攸（xuyou_sp）](../generals/xuyou_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 成略**：「成略」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 成略**：「成略」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **判定与控顶 · 恃才**：「恃才」的判定/控顶策略：什么时候改判或控顶，哪些判定值得交牌？
- [ ] **补牌分配 · 恃才**：「恃才」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 许攸（xuyou） | 3 / male / qun | `brawl` | 控制 / 影响手牌 | 成略、恃才、寸目 | auto-draft |

## 技能组与差异

### 成略（xuyou_chenglue）

- 许攸（xuyou） · `xuyou_chenglue`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：转换技，出牌阶段限一次。阳：你可以摸一张牌，然后弃置两张手牌；阴：你可以摸两张牌，然后弃置一张手牌。若如此做，直到回合结束，你使用与弃置牌相同花色的牌无距离和次数限制。
  - 引用：实现 8 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/conversion-skill.ts`×1、`src/engine/game-actions/base.ts`×1 等 5 个文件）；AI 5 处（`src/engine/ai-play-skill-offers.ts`×4、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-spec-limit-1.ts`×5、`checks/repo/_selectors-check.ts`×1）；登记：否
- 文本一致性：一致

### 恃才（xuyou_shicai）

- 许攸（xuyou） · `xuyou_shicai`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用一张牌结算结束后，若此牌与你本回合使用过的牌类型均不同，你可以将此牌置于牌堆顶，然后摸一张牌。
  - 引用：实现 4 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-11.ts`×2、`checks/engine/_checks-skills-3.ts`×1、`checks/modes/HappyPair/_checks-pair.ts`×1）；登记：否
- 文本一致性：一致

### 寸目（xuyou_cunmu）

- 许攸（xuyou） · `xuyou_cunmu`（锁定技（locked）；摸牌阶段（on_draw_cards））
  - 权威描述：锁定技，当你摸牌时，改为从牌堆底摸牌。
  - 引用：实现 2 处（`src/engine/game-actions/xuyou-skills.ts`×1、`src/engine/turn-phase-flow.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（许攸）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 成略**（许攸）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 成略**（许攸）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 成略**（许攸）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 成略**（许攸）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 成略**（许攸）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 恃才**（许攸）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **机制 · 寸目**（许攸）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 许攸（xuyou）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：成略（`xuyou_chenglue`）、恃才（`xuyou_shicai`）、寸目（`xuyou_cunmu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuyou
```
