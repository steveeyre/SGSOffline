---
schema: 3
id: zhaoyun_jing
name: 赵云-竞 / SP赵云
status: auto-draft
sourceHash: 4adbadf93c91dd1196150be0a790f28c12d817e3ec714060ec80ce8a11cb4205
---

# 赵云-竞 / SP赵云（zhaoyun_jing）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：赵云-竞（zhaoyun_jing）、SP赵云（zhaoyun_sp）
- 定位：回复；直伤 / 技能直伤
- 合并形态数：2
- 审校优先级：7（变体（竞）；变体（SP））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`4adbadf93c91`
- 同族其他技能组（技能组不同，不合并）：[赵云（zhaoyun）](../generals/zhaoyun.md)、[势赵云（zhaoyun_shi）](../generals/zhaoyun_shi.md)、[界赵云（zhaoyun_jie）](../generals/zhaoyun_jie.md)、[神赵云（zhaoyun_shen）](../generals/zhaoyun_shen.md)、[闪赵云（zhaoyun_shan）](../generals/zhaoyun_shan.md)、[谋赵云（zhaoyun_mou）](../generals/zhaoyun_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 救主**：「救主」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 冲阵**：「冲阵」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 赵云-竞（zhaoyun_jing） | 4 / male / shu | `classic2013`、`balance`、`balance_ext` | 回复 | 龙胆、救主 | auto-draft |
| SP赵云（zhaoyun_sp） | 4 / male / qun | `brawl` | 直伤 / 技能直伤 | 龙胆、冲阵 | auto-draft |

## 技能组与差异

### 龙胆（zhaoyun_longdan）

- 赵云-竞（zhaoyun_jing）、SP赵云（zhaoyun_sp） · `zhaoyun_longdan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可将【杀】当【闪】使用或打出，也可将【闪】当【杀】使用或打出。
  - 引用：实现 13 处（`src/engine/hand-tendency.ts`×3、`src/engine/game-actions/dodge-response.ts`×2、`src/engine/game-actions/card-play-tail.ts`×1 等 10 个文件）；AI 17 处（`src/engine/ai-forecast.ts`×4、`src/engine/ai-keep.ts`×2、`src/engine/ai-respond-helpers.ts`×2 等 9 个文件）；检查 5 处（`checks/engine/_checks-zhaoyun-jie.ts`×2、`checks/engine/_checks-engine-rules.ts`×1、`checks/engine/_checks-skills-1.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 救主（zhaoyun_jiuzhu）

- 赵云-竞（zhaoyun_jing） · `zhaoyun_jiuzhu`（被动技（passive）；濒死时（on_dying））
  - 权威描述：己方其他角色濒死时，若你体力>1，你可失去1点体力并弃一张牌，令其回复1点体力。
  - 引用：实现 3 处（`src/engine/game-actions/respond-confirm.ts`×1、`src/engine/hand-tendency.ts`×1、`src/modes/FightTheLandlord/landlord-draft.ts`×1）；AI 3 处（`src/engine/ai-forecast.ts`×1、`src/engine/ai-respond-helpers.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/modes/FightTheLandlord/_checks-ddz.ts`×1）；登记：否
- 文本一致性：一致

### 冲阵（zhaoyun_sp_chongzhen）

- SP赵云（zhaoyun_sp） · `zhaoyun_sp_chongzhen`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你发动“龙胆”使用或打出一张手牌时，你可以获得对方的一张手牌或对对方造成1点伤害。若其因此失去了最后一张手牌或进入了濒死状态，你摸两张牌。
  - 引用：实现 7 处（`src/engine/game-actions/skill-core.ts`×3、`src/engine/game-actions/card-play.ts`×2、`src/engine/game-actions/responses/direct-damage.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-2.ts`×2、`checks/engine/_checks-spec-optional-16.ts`×2、`checks/engine/_checks-zhaoyun-jie.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（赵云-竞）：桃与回复优先保证自己/核心队友不进斩杀线，注意手牌上限与溢出。
- **时机 · 龙胆**（赵云-竞、SP赵云）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **复用 · 龙胆**（赵云-竞）：与 SP赵云 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 救主**（赵云-竞）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 救主**（赵云-竞）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **回复 · 救主**（赵云-竞）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **定位**（SP赵云）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **复用 · 龙胆**（SP赵云）：与 赵云-竞 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 冲阵**（SP赵云）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 赵云-竞（zhaoyun_jing）

- 定位：回复
- 体力/性别/势力：4 / male / shu
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：竞（基武将：赵云（zhaoyun））
- 技能：龙胆（`zhaoyun_longdan`）、救主（`zhaoyun_jiuzhu`）

### SP赵云（zhaoyun_sp）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：SP（基武将：赵云（zhaoyun））
- 技能：龙胆（`zhaoyun_longdan`）、冲阵（`zhaoyun_sp_chongzhen`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhaoyun_jing
```
