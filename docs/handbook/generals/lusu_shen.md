---
schema: 3
id: lusu_shen
name: 神鲁肃
status: auto-draft
sourceHash: 568883e191ba6e484b35623284522a309f438b030bf128f060ba21977ee06273
---

# 神鲁肃（lusu_shen）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：神鲁肃（lusu_shen）
- 定位：辅助 / 进攻辅助
- 合并形态数：1
- 审校优先级：13（变体（神））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`568883e191ba`
- 同族其他技能组（技能组不同，不合并）：[界鲁肃（lusu_jie）](../generals/lusu_jie.md)、[谋鲁肃（lusu_mou）](../generals/lusu_mou.md)、[SP鲁肃（lusu_sp）](../generals/lusu_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 榻谟**：「榻谟」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **使用时机 · 榻谟**：「榻谟」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **给牌目标 · 定州**：「定州」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **发动时机 · 定州**：「定州」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 神鲁肃（lusu_shen） | 3 / male / wu | `brawl` | 辅助 / 进攻辅助 | 榻谟、定州、智盟 | auto-draft |

## 技能组与差异

### 榻谟（lusu_tamo）

- 神鲁肃（lusu_shen） · `lusu_jing_tamo`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你失去1点体力，然后重新排列所有角色的座次（统率三军模式中，此调整不影响行动顺序）。
  - 引用：实现 11 处（`src/engine/game-actions/responses/support.ts`×5、`src/engine/game-actions/skill-resolve.ts`×5、`src/engine/activation-preselect.ts`×1）；AI 3 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-zero-assert.ts`×3、`checks/engine/_legal-check.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：是
- 文本一致性：一致

### 定州（lusu_dingzhou）

- 神鲁肃（lusu_shen） · `lusu_jing_dingzhou`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以交给一名场上有牌的其他角色X张牌（X为其场上的牌的数量），然后你获得其场上的所有牌。
  - 引用：实现 8 处（`src/engine/game-actions/skill-resolve.ts`×5、`src/engine/game-actions/respond.ts`×1、`src/engine/game-actions/responses/support.ts`×1 等 4 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-4b.ts`×2、`checks/engine/_checks-ai-b.ts`×1 等 5 个文件）；登记：是
- 文本一致性：一致

### 智盟（lusu_zhimeng）

- 神鲁肃（lusu_shen） · `lusu_jing_zhimeng`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：回合结束后，你可以选择一名手牌数不大于Y的其他角色（Y为你的手牌数+1），与其交换手牌。
  - 引用：实现 9 处（`src/engine/game-actions/responses/support.ts`×3、`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/activation-preselect.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-4b.ts`×2、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（神鲁肃）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **目标**（神鲁肃）：拆装备标签：优先拆掉能改变距离/防御/爆发的关键装备。
- **时机 · 榻谟**（神鲁肃）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 榻谟**（神鲁肃）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 榻谟**（神鲁肃）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **代价 · 榻谟**（神鲁肃）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **时机 · 定州**（神鲁肃）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 定州**（神鲁肃）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 智盟**（神鲁肃）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 神鲁肃（lusu_shen）

- 定位：辅助 / 进攻辅助
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：神（未找到同名基武将，按独立卡处理）
- 副标签：给牌、拆装备
- 技能：榻谟（`lusu_jing_tamo`）、定州（`lusu_jing_dingzhou`）、智盟（`lusu_jing_zhimeng`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lusu_shen
```
