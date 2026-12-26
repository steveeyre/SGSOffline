---
schema: 3
id: malun
name: 马伦
status: auto-draft
sourceHash: 2d1a631e673bc7c033ba2768a717fee69503c93fc43ab123e8d5ccde064ab2c5
---

# 马伦（malun）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：马伦（malun）
- 定位：牌差 / 利用废牌
- 合并形态数：1
- 审校优先级：8
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`2d1a631e673b`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 辩眉**：「辩眉」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 辩眉**：「辩眉」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **转化优先级 · 营盈**：「营盈」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 营盈**：「营盈」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 马伦（malun） | 3 / female / qun | `brawl` | 牌差 / 利用废牌 | 辩眉、营盈 | auto-draft |

## 技能组与差异

### 辩眉（malun_bianmei）

- 马伦（malun） · `malun_bianmei`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以与一名手牌比你多一张的角色拼点，赢者可以摸一张牌，或摸两张牌并令对方收回拼点牌，若你赢，你可以再一次发动“辩眉”。
  - 引用：实现 2 处（`src/engine/game-actions/pindian.ts`×1、`src/engine/game-actions/zhangni-skills.ts`×1）；AI 10 处（`src/engine/local-ai-play-candidates.ts`×9、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-ai.ts`×2、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 营盈（malun_yingying）

- 马伦（malun） · `malun_yingying`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以将手牌数调整为手牌上限，视为使用或打出一张【杀】或【闪】。若你因“营盈”累计的摸牌数大于弃牌数，则你只能通过弃牌发动“营盈”。
  - 引用：实现 1 处（`src/engine/game-actions/zhangni-skills.ts`×1）；AI 8 处（`src/engine/local-ai-play-candidates.ts`×7、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-ai.ts`×1、`checks/engine/_checks-engine-rules.ts`×1、`checks/engine/_checks-preselect-options.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（马伦）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 辩眉**（马伦）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 辩眉**（马伦）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 营盈**（马伦）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 营盈**（马伦）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 营盈**（马伦）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 马伦（malun）

- 定位：牌差 / 利用废牌
- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：无
- 技能：辩眉（`malun_bianmei`）、营盈（`malun_yingying`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=malun
```
