---
schema: 3
id: caozhen
name: 曹真
status: auto-draft
sourceHash: 78f88c712d8127c18a1f5181c087139d692d2adf6b576baa5cd5b6736b0a7eef
---

# 曹真（caozhen）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：曹真（caozhen）
- 定位：控制 / 限制出牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`78f88c712d81`
- 同族其他技能组（技能组不同，不合并）：[势曹真（caozhen_shi）](../generals/caozhen_shi.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 镇敌**：「镇敌」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 镇敌**：「镇敌」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **发动时机 · 明伐**：「明伐」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 曹真（caozhen） | 4 / male / wei | `brawl` | 控制 / 限制出牌 | 镇敌、明伐 | auto-draft |

## 技能组与差异

### 镇敌（caozhen_zhendi）

- 曹真（caozhen） · `caozhen_zhendi`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时或当你受到伤害后，你可以令一名角色摸一张牌，然后其不能使用和打出牌直到本回合结束或其的体力值改变。
  - 引用：实现 1 处（`src/engine/game-actions/caozhen-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-caozhen.ts`×2）；登记：否
- 文本一致性：一致

### 明伐（caozhen_mingfa）

- 曹真（caozhen） · `caozhen_mingfa`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以对一名体力值大于1的角色造成1点伤害，然后此技能失效直到其死亡或回复体力。
  - 引用：实现 1 处（`src/engine/game-actions/caozhen-skills.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-caozhen.ts`×6）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（曹真）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 镇敌**（曹真）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 明伐**（曹真）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **回复 · 明伐**（曹真）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 曹真（caozhen）

- 定位：控制 / 限制出牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：镇敌（`caozhen_zhendi`）、明伐（`caozhen_mingfa`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caozhen
```
