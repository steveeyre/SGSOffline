---
schema: 3
id: zhangzhaozhanghong_jie
name: 界张昭张纮
status: auto-draft
sourceHash: 3cce8db1811af6f3506f438e6561b91c946b3e2bd10af92bb3d35311ee90efb3
---

# 界张昭张纮（zhangzhaozhanghong_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界张昭张纮（zhangzhaozhanghong_jie）
- 定位：牌差 / 少弃牌
- 合并形态数：1
- 审校优先级：9（变体（界））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`3cce8db1811a`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 直谏**：「直谏」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 直谏**：「直谏」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **给牌目标 · 固政**：「固政」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **使用时机 · 固政**：「固政」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界张昭张纮（zhangzhaozhanghong_jie） | 3 / male / wu | `brawl` | 牌差 / 少弃牌 | 直谏、固政 | auto-draft |

## 技能组与差异

### 直谏（zhangzhao_zhijian）

- 界张昭张纮（zhangzhaozhanghong_jie） · `zhangzhao_zhijian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以将一张装备牌置入一名其他角色的装备区（可替换原装备），然后摸一张牌。
  - 引用：实现 3 处（`src/engine/game-actions/card-play-tail.ts`×1、`src/engine/game-actions/skill-use.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-engine-rules.ts`×1）；登记：否
- 文本一致性：一致

### 固政（zhangzhao_guzheng）

- 界张昭张纮（zhangzhaozhanghong_jie） · `zhangzhao_guzheng`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：每阶段限一次，当其他角色的至少两张牌因弃置而置入弃牌堆后，你可以将其中一张牌交给该角色，然后你可以获得其余的牌。
  - 引用：实现 4 处（`src/engine/turn-discard-phase.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/options.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-zero-assert.ts`×3、`checks/engine/_checks-spec-optional-24.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界张昭张纮）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 直谏**（界张昭张纮）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **时机 · 固政**（界张昭张纮）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 固政**（界张昭张纮）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 固政**（界张昭张纮）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界张昭张纮（zhangzhaozhanghong_jie）

- 定位：牌差 / 少弃牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：直谏（`zhangzhao_zhijian`）、固政（`zhangzhao_guzheng`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangzhaozhanghong_jie
```
