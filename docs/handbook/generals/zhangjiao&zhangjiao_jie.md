---
schema: 3
id: zhangjiao
name: 张角 / 界张角
status: auto-draft
sourceHash: 75ad2b9166c57a4b79af5ca4055c5cdee22cf8c67ff559ebb120aba6b63adf94
---

# 张角 / 界张角（zhangjiao）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：张角（zhangjiao）、界张角（zhangjiao_jie）
- 定位：直伤 / 技能直伤
- 合并形态数：2
- 审校优先级：21（变体（界）；长文本技能：雷击；主公技模式差异）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`75ad2b9166c5`
- 同族其他技能组（技能组不同，不合并）：[闪张角（zhangjiao_shan）](../generals/zhangjiao_shan.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「雷击、鬼道」上的文本/数值不同（涉及 界张角、张角）：哪些操作可共用、哪些必须按形态分开？
- [ ] **补牌分配 · 鬼道**：「鬼道」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **给牌目标 · 黄天**：「黄天」的给牌/分配目标：给谁、给什么、自己至少留几张？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张角（zhangjiao） | 3 / male / qun | `balance`、`balance_ext` | 直伤 / 技能直伤 | 雷击、鬼道 | auto-draft |
| 界张角（zhangjiao_jie） | 3 / male / qun | `brawl` | 直伤 / 技能直伤 | 雷击、鬼道、黄天 | auto-draft |

## 技能组与差异

### 雷击（zhangjiao_leiji）

- 界张角（zhangjiao_jie） · `zhangjiao_jie_leiji`（被动技（passive）；判定时（on_judge））
  - 权威描述：①当你使用或打出【闪】时，或使用【闪电】时，你可以进行一次判定；②当你的判定牌生效后，若此牌为黑色，你可以选择一名角色，然后若此牌的花色为：♠，你对其造成2点雷电伤害；♣，你回复1点体力并对其造成1点雷电伤害。
  - 引用：实现 14 处（`src/engine/game-actions/judge.ts`×5、`src/engine/general-meta.ts`×4、`src/engine/hand-tendency.ts`×2 等 6 个文件）；AI 3 处（`src/engine/local-ai.ts`×2、`src/engine/ai-synergy.ts`×1）；检查 6 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-skills-2.ts`×1、`checks/engine/_checks-spec-optional-5.ts`×1 等 5 个文件）；登记：否
- 张角（zhangjiao） · `zhangjiao_leiji`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用或打出【闪】时，你可以令一名其他角色进行一次判定，若结果为：♠，你对其造成2点雷电伤害；♣，你回复1点体力并对其造成1点雷电伤害。
  - 引用：实现 8 处（`src/engine/general-meta.ts`×4、`src/engine/game-actions/judge.ts`×2、`src/engine/hand-tendency.ts`×2）；AI 2 处（`src/engine/ai-synergy.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_pending-coverage-check.ts`×1、`checks/engine/_variant-text-data.ts`×1、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 鬼道（zhangjiao_guidao）

- 张角（zhangjiao） · `zhangjiao_guidao`（被动技（passive）；判定时（on_judge））
  - 权威描述：当一名角色的判定牌生效前，你可以打出一张黑色牌替换之。
  - 引用：实现 6 处（`src/engine/general-meta.ts`×2、`src/engine/turn-judge-phase.ts`×2、`src/engine/game-actions/respond-simple.ts`×1 等 4 个文件）；AI 4 处（`src/engine/ai-forecast.ts`×1、`src/engine/ai-respond-branches.ts`×1、`src/engine/ai-synergy.ts`×1 等 4 个文件）；检查 3 处（`checks/modes/_checks-oddity.ts`×2、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界张角（zhangjiao_jie） · `zhangjiao_jie_guidao`（被动技（passive）；判定时（on_judge））
  - 权威描述：当一名角色的判定牌生效前，你可以打出一张黑色牌替换之，然后若你打出的牌为♠2~9，你摸一张牌。
  - 引用：实现 9 处（`src/engine/turn-judge-phase.ts`×4、`src/engine/game-actions/respond-simple.ts`×2、`src/engine/general-meta.ts`×2 等 4 个文件）；AI 6 处（`src/engine/ai-respond-branches.ts`×2、`src/engine/local-ai.ts`×2、`src/engine/ai-forecast.ts`×1 等 4 个文件）；检查 4 处（`checks/engine/_variant-text-data.ts`×2、`checks/modes/_checks-oddity.ts`×2）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 黄天（zhangjiao_huangtian）

- 界张角（zhangjiao_jie） · `zhangjiao_jie_huangtian`（被动技（passive）；使用牌时（on_use_card）；主公技）
  - 权威描述：主公技，其他群势力角色的出牌阶段限一次，该角色可以交给你一张【闪】或【闪电】。
  - 引用：实现 1 处（`src/engine/game-actions/lord-more-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-state.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张角、界张角）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 雷击**（张角）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 雷击**（张角、界张角）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **回复 · 雷击**（张角、界张角）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 鬼道**（张角、界张角）：判定前检查改判牌/花色；只为关键判定（乐/兵粮/闪电/八卦等）交牌。
- **结算 · 鬼道**（张角、界张角）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 鬼道**（张角、界张角）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 雷击**（界张角）：判定前检查改判牌/花色；只为关键判定（乐/兵粮/闪电/八卦等）交牌。
- **留牌 · 雷击**（界张角）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 黄天**（界张角）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 黄天**（界张角）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **模式 · 黄天**（界张角）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 张角（zhangjiao）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / male / qun
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：雷击（`zhangjiao_leiji`）、鬼道（`zhangjiao_guidao`）

### 界张角（zhangjiao_jie）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：界（基武将：张角（zhangjiao））
- 技能：雷击（`zhangjiao_jie_leiji`）、鬼道（`zhangjiao_jie_guidao`）、黄天（`zhangjiao_jie_huangtian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangjiao
```
