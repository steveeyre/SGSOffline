---
schema: 3
id: guanyu
name: 关羽 / 界关羽
status: auto-draft
sourceHash: 72fd6bcf678ba25021b99d849bd8050c12a0101b641f2f19c3d511694508aa79
---

# 关羽 / 界关羽（guanyu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：关羽（guanyu）、界关羽（guanyu_jie）
- 定位：菜刀 / 加伤
- 合并形态数：2
- 审校优先级：9（长文本技能：忠义；变体（界））
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`72fd6bcf678b`
- 同族其他技能组（技能组不同，不合并）：[SP关羽（guanyu_sp）](../generals/guanyu_sp.md)、[谋关羽（guanyu_mou）](../generals/guanyu_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「武圣」上的文本/数值不同（涉及 界关羽、关羽）：哪些操作可共用、哪些必须按形态分开？
- [ ] **使用时机 · 忠义**：「忠义」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **发动时机 · 忠义**：「忠义」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **发动时机 · 义绝**：「义绝」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 义绝**：「义绝」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 关羽（guanyu） | 4 / male / shu | `classic2013`、`balance`、`balance_ext` | 菜刀 / 加伤 | 武圣、忠义 | auto-draft |
| 界关羽（guanyu_jie） | 4 / male / shu | `brawl` | 菜刀 / 加伤 | 武圣、义绝 | auto-draft |

## 技能组与差异

### 武圣（guanyu_wusheng）

- 界关羽（guanyu_jie） · `guanyu_jie_wusheng`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：①你可以将一张红色牌当【杀】使用或打出；②你使用【杀】无距离限制。
  - 引用：实现 15 处（`src/engine/game-actions/card-play.ts`×7、`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/game-actions/card-use.ts`×2 等 7 个文件）；AI 13 处（`src/engine/ai-forecast.ts`×4、`src/engine/ai-synergy.ts`×3、`src/engine/local-ai.ts`×2 等 7 个文件）；检查 25 处（`checks/engine/_checks-skill-cache.ts`×12、`checks/engine/_checks-ai-b.ts`×8、`checks/engine/_checks-core.ts`×2 等 5 个文件）；登记：否
- 关羽（guanyu） · `guanyu_wusheng`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可以将一张红色牌当【杀】使用或打出；你使用♦【杀】无距离限制。
  - 引用：实现 8 处（`src/engine/game-actions/card-play.ts`×3、`src/engine/game-actions/card-play-tail.ts`×1、`src/engine/game-actions/card-use.ts`×1 等 6 个文件）；AI 11 处（`src/engine/ai-synergy.ts`×3、`src/engine/ai-forecast.ts`×2、`src/engine/local-ai.ts`×2 等 7 个文件）；检查 19 处（`checks/engine/_checks-skill-cache.ts`×12、`checks/engine/_checks-ai-b.ts`×3、`checks/engine/_checks-core.ts`×2 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 忠义（guanyu_zhongyi）

- 关羽（guanyu） · `guanyu_zhongyi`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可以在任意名己方角色武将上各放置一张牌，然后摸等量张牌。武将牌上有“忠义”牌的角色使用【杀】无视目标防具，且下一次【杀】造成的伤害+1。此【杀】结算完毕后，将“忠义”牌置入弃牌堆。
  - 引用：实现 5 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-2.ts`×4、`checks/engine/_checks-core.ts`×1）；登记：否
- 文本一致性：一致

### 义绝（guanyu_yijue）

- 界关羽（guanyu_jie） · `guanyu_jie_yijue`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置一张牌，令一名其他角色展示一张手牌，若此牌为：红色，你获得此牌且你可以令其回复1点体力；黑色，其所有非锁定技失效且不能使用或打出手牌、你使用♥【杀】对其造成的伤害+1。
  - 引用：实现 6 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/game-actions/brawl-passive-new-skills.ts`×1、`src/engine/game-actions/respond-confirm-cases.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-skills-2b.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（关羽、界关羽）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 武圣**（关羽、界关羽）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **目标 · 武圣**（关羽、界关羽）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 武圣**（关羽、界关羽）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 忠义**（关羽）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 忠义**（关羽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 忠义**（关羽）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **边界 · 忠义**（关羽）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 义绝**（界关羽）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 义绝**（界关羽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 义绝**（界关羽）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 义绝**（界关羽）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **回复 · 义绝**（界关羽）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 关羽（guanyu）

- 定位：菜刀 / 加伤
- 体力/性别/势力：4 / male / shu
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：武圣（`guanyu_wusheng`）、忠义（`guanyu_zhongyi`）

### 界关羽（guanyu_jie）

- 定位：菜刀 / 加伤
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：界（基武将：关羽（guanyu））
- 技能：武圣（`guanyu_jie_wusheng`）、义绝（`guanyu_jie_yijue`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guanyu
```
