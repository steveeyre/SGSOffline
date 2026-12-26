---
schema: 3
id: xuhuang_xing
name: 星徐晃
status: auto-draft
sourceHash: adf5f14eb8bab05d11314b0cdb46ff15b18d7d63edb7fc4608225bb4a3c1de6f
---

# 星徐晃（xuhuang_xing）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：星徐晃（xuhuang_xing）
- 定位：辅助 / 主动补牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`adf5f14eb8ba`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 治严**：「治严」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **发动时机 · 治严**：「治严」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 星徐晃（xuhuang_xing） | 4 / male / wei | `brawl` | 辅助 / 主动补牌 | 治严 | auto-draft |

## 技能组与差异

### 治严（xuhuang_xing_zhiyan）

- 星徐晃（xuhuang_xing） · `xuhuang_xing_zhiyan`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段各限一次，你可以将多于体力值的手牌（手牌数−体力值张）交给一名其他角色，或将手牌数补至体力上限。
  - 引用：实现 2 处（`src/engine/game-actions/card-play-tail.ts`×1、`src/engine/game-actions/skill-use.ts`×1）；AI 8 处（`src/engine/local-ai-play-tail.ts`×7、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-1.ts`×3）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（星徐晃）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 治严**（星徐晃）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 治严**（星徐晃）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 星徐晃（xuhuang_xing）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：治严（`xuhuang_xing_zhiyan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuhuang_xing
```
