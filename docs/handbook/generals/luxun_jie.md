---
schema: 3
id: luxun_jie
name: 界陆逊
status: auto-draft
sourceHash: 0f3eac3ccb562dd977a1a78f7f0ed44585ddf84faefcd2a261d6951fbb7f70df
---

# 界陆逊（luxun_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界陆逊（luxun_jie）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：7（变体（界））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`0f3eac3ccb56`
- 同族其他技能组（技能组不同，不合并）：[谋陆逊（luxun_mou）](../generals/luxun_mou.md)、[闪陆逊（luxun_shan）](../generals/luxun_shan.md)、[SP陆逊（luxun_sp）](../generals/luxun_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 连营**：「连营」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界陆逊（luxun_jie） | 3 / male / wu | `balance_ext`、`brawl` | 辅助 / 条件补牌 | 谦逊、连营 | auto-draft |

## 技能组与差异

### 谦逊（luxun_qianxun）

- 界陆逊（luxun_jie） · `luxun_jie_qianxun`（被动技（passive）；on_used_as_target）
  - 权威描述：当一张延时锦囊牌或其他角色使用的普通锦囊牌对你生效时，若你是此牌的唯一目标，你可以将所有手牌置于武将牌上，然后于当前回合结束时获得之。
  - 引用：实现 5 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-40.ts`×2、`checks/engine/_checks-skills-4.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 连营（luxun_lianying）

- 界陆逊（luxun_jie） · `luxun_jie_lianying`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当你失去最后的手牌后，你可以令至多X名角色各摸一张牌（X为你此次失去的手牌数）。
  - 引用：实现 11 处（`src/engine/general-meta.ts`×3、`src/engine/game-actions/base.ts`×2、`src/engine/turn-discard-phase.ts`×2 等 7 个文件）；AI 2 处（`src/engine/ai-synergy.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-4.ts`×1、`checks/engine/_checks-spec-optional-5.ts`×1、`checks/engine/_skill-confirm-policy.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界陆逊）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 谦逊**（界陆逊）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 连营**（界陆逊）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 界陆逊（luxun_jie）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / wu
- 将池：`balance_ext`、`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：谦逊（`luxun_jie_qianxun`）、连营（`luxun_jie_lianying`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luxun_jie
```
