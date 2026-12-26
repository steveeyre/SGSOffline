---
schema: 3
id: machao
name: 马超 / 界马超 / 谋马超
status: auto-draft
sourceHash: 7fc591ab0a18c06c9e2d58bd65fd7783f27c6f05d7e374e8543ab2e98e262319
---

# 马超 / 界马超 / 谋马超（machao）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：马超（machao）、界马超（machao_jie）、谋马超（machao_mou）
- 定位：菜刀 / 强中
- 合并形态数：3
- 审校优先级：9（变体（界）；变体（谋））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`7fc591ab0a18`
- 同族其他技能组（技能组不同，不合并）：[SP马超（machao_sp）](../generals/machao_sp.md)、[闪马超（machao_shan）](../generals/machao_shan.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/machao.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 马超（machao） | 4 / male / shu | `classic2013` | 菜刀 / 强中 | 马术、铁骑 | auto-draft |
| 界马超（machao_jie） | 4 / male / shu | `balance`、`balance_ext` | 菜刀 / 强中 | 马术、铁骑 | auto-draft |
| 谋马超（machao_mou） | 4 / male / shu | `brawl` | 菜刀 / 强中 | 马术、铁骑 | auto-draft |

## 技能组与差异

### 马术（machao_mashu）

- 马超（machao）、界马超（machao_jie）、谋马超（machao_mou） · `machao_mashu`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你计算与其他角色的距离-1。
  - 引用：实现 1 处（`src/engine/game-state.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-2b.ts`×4、`checks/engine/_legal-check.ts`×1）；登记：否
- 文本一致性：一致

### 铁骑（machao_tieqi）

- 界马超（machao_jie） · `machao_jie_tieqi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】指定目标后，你可以令其本回合所有非锁定技失效，然后判定；除非其弃置一张与判定结果花色相同的牌，否则其不能使用【闪】响应此【杀】。
  - 引用：实现 15 处（`src/engine/game-actions/card-play.ts`×8、`src/engine/ai-respond/skill-activate-confirm.ts`×3、`src/engine/game-actions/respond-skill-activate.ts`×2 等 5 个文件）；AI 10 处（`src/engine/ai-synergy.ts`×4、`src/engine/local-ai.ts`×4、`src/engine/local-ai-play-candidates.ts`×2）；检查 15 处（`checks/engine/_checks-engine-rules.ts`×7、`checks/engine/_checks-ai.ts`×4、`checks/engine/_variant-text-data.ts`×2 等 5 个文件）；登记：否
- 马超（machao） · `machao_tieqi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你使用【杀】指定目标后，可判定：红色则目标不能使用【闪】。
  - 引用：实现 9 处（`src/engine/game-actions/card-play.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/respond-skill-activate.ts`×1 等 5 个文件）；AI 6 处（`src/engine/ai-synergy.ts`×2、`src/engine/local-ai-play-candidates.ts`×2、`src/engine/local-ai.ts`×2）；检查 7 处（`checks/engine/_checks-ai.ts`×4、`checks/engine/_checks-engine-rules.ts`×1、`checks/engine/_variant-text-data.ts`×1 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 铁骑（machao_mou_tieqi）

- 谋马超（machao_mou） · `machao_mou_tieqi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】指定一名角色为目标后，你可以令此【杀】不可响应并令该角色非锁定技于本回合内失效，然后你与其同时展示一张手牌，若你与其展示牌的颜色均为：红，你摸两张牌；黑，你获得其一张牌。
  - 引用：实现 9 处（`src/engine/game-actions/card-play.ts`×4、`src/engine/game-actions/respond-confirm-cases.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 5 个文件）；AI 6 处（`src/engine/ai-synergy.ts`×2、`src/engine/local-ai-play-candidates.ts`×2、`src/engine/local-ai.ts`×2）；检查 16 处（`checks/engine/_checks-engine-rules.ts`×10、`checks/engine/_checks-zhouyu-jie.ts`×3、`checks/engine/_checks-spec-optional-7.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 马术：锁定计算与其他角色距离-1，天然不怕短手，适合跨位集火/收残血；有武器时优先拿+1马或关键防具。
- 界马超铁骑：杀指定目标后令其本回合非锁定技失效，再判定；目标需弃一张与判定花色相同的牌才能用闪。对1张牌的敌人几乎必中，对卖血/回合外防御技能（郭嘉、荀彧、小乔、张角等）先铁骑封技能再输出。
- 铁骑配合：先杀封技能，再决斗/南蛮/万箭/火攻，让卖血/防御技能失效；可让队友集火被铁骑封技能的目标，别只追自己克制的卖血将。
- 不要乱铁骑队友：需要卖血队友刷牌时可以不发动铁骑；铁骑不是锁定技，面对队友可放弃；对张角用铁骑要防判定牌被鬼道利用。
- 谋马超铁骑：杀不可响应且目标非锁定技失效，然后双方展示一张手牌：均红你摸2，均黑你获得其1张；出杀前整理手牌颜色（想摸2多留红、想偷牌多留黑），利用不可响应稳定压血/收牌。
- 4血摸牌白：不断杀最重要，留杀/丈八蛇矛/连弩；被乐不思蜀跳过出牌就断节奏，留无懈/解乐牌。
- 铁骑判定牌属于马超自己，郭嘉不能收、小乔不能红颜；小乔被铁骑后无法天香。
- 面对装备八卦阵的目标，先弃同花色牌才能发动八卦；黑杀仍受仁王盾影响，普通杀仍受藤甲影响。

来源：[界限突破武将：马超攻略文（三国杀OL官网）](https://sanguosha.com/news/20161222_6284_0117)、[界马超使用技巧（抖音百科）](https://m.baike.com/wiki/%E9%A9%AC%E8%B6%85/21802811)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（马超、界马超、谋马超）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 马术**（马超、界马超、谋马超）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 马术**（马超、界马超、谋马超）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **复用 · 马术**（马超）：与 界马超、谋马超 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 铁骑**（马超、界马超、谋马超）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 铁骑**（马超、界马超）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 铁骑**（马超、界马超）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **复用 · 马术**（界马超）：与 马超、谋马超 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **代价 · 铁骑**（界马超）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **复用 · 马术**（谋马超）：与 马超、界马超 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 马超（machao）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / shu
- 将池：`classic2013`
- 变体关系：无
- 技能：马术（`machao_mashu`）、铁骑（`machao_tieqi`）

### 界马超（machao_jie）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / shu
- 将池：`balance`、`balance_ext`
- 变体关系：界（基武将：马超（machao））
- 技能：马术（`machao_mashu`）、铁骑（`machao_jie_tieqi`）

### 谋马超（machao_mou）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：谋（基武将：马超（machao））
- 技能：马术（`machao_mashu`）、铁骑（`machao_mou_tieqi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=machao
```
