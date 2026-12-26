---
schema: 3
id: wuguotai_jie
name: 界吴国太
status: auto-draft
sourceHash: e95069b3465da90adde78b923ad851c288af8e24505d8ee757aa9debe4804661
---

# 界吴国太（wuguotai_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界吴国太（wuguotai_jie）
- 定位：回复
- 合并形态数：1
- 审校优先级：9（变体（界））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`e95069b3465d`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 甘露**：「甘露」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 甘露**：「甘露」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **代价取舍 · 补益**：「补益」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 补益**：「补益」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界吴国太（wuguotai_jie） | 3 / female / wu | `brawl` | 回复 | 甘露、补益 | auto-draft |

## 技能组与差异

### 甘露（wuguotai_ganlu）

- 界吴国太（wuguotai_jie） · `wuguotai_jie_ganlu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令两名角色交换装备区里的牌，然后若他们装备区里的牌数之差大于X（X为你已损失的体力值），你弃置两张手牌。
  - 引用：实现 5 处（`src/engine/game-actions/skill-resolve.ts`×4、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-4.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：是
- 文本一致性：一致

### 补益（wuguotai_buyi）

- 界吴国太（wuguotai_jie） · `wuguotai_jie_buyi`（被动技（passive）；濒死时（on_dying））
  - 权威描述：当一名角色进入濒死状态时，你可以展示其一张手牌，然后若此牌不为基本牌，该角色弃置此牌并回复1点体力。若其因此弃置了最后的手牌，其摸一张牌。
  - 引用：实现 5 处（`src/engine/game-actions/wuguotai-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-asks-branches.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_checks-spec-optional-5.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界吴国太）：桃与回复优先保证自己/核心队友不进斩杀线，注意手牌上限与溢出。
- **时机 · 甘露**（界吴国太）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 甘露**（界吴国太）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 甘露**（界吴国太）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 补益**（界吴国太）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 补益**（界吴国太）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **回复 · 补益**（界吴国太）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界吴国太（wuguotai_jie）

- 定位：回复
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：甘露（`wuguotai_jie_ganlu`）、补益（`wuguotai_jie_buyi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wuguotai_jie
```
