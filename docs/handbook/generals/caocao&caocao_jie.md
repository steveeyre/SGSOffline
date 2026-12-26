---
schema: 3
id: caocao
name: 曹操 / 界曹操
status: auto-draft
sourceHash: 1552269a72e97b52a8718a07b7e851e78913de9e0814c75548accb07dc584022
---

# 曹操 / 界曹操（caocao）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：曹操（caocao）、界曹操（caocao_jie）
- 定位：防御 / 肉盾
- 合并形态数：2
- 审校优先级：19（主公技模式差异；变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`1552269a72e9`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/caocao.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 曹操（caocao） | 4 / male / wei | `classic2013` | 防御 / 肉盾 | 奸雄、横槊 | auto-draft |
| 界曹操（caocao_jie） | 4 / male / wei | `balance`、`balance_ext`、`brawl` | 防御 / 肉盾 | 奸雄、清正、述志、横槊 | auto-draft |

## 技能组与差异

### 奸雄（caocao_jianxiong）

- 曹操（caocao） · `caocao_jianxiong`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：你受到伤害后，可获得造成此伤害的牌。
  - 引用：实现 10 处（`src/engine/game-actions/caoying-skills.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/damage-triggers.ts`×2 等 5 个文件）；AI 6 处（`src/engine/ai-damage.ts`×2、`src/engine/ai-respond-helpers.ts`×1、`src/engine/ai-skill-option.ts`×1 等 5 个文件）；检查 26 处（`checks/engine/_checks-shefu.ts`×5、`checks/engine/_checks-liuqi-sp.ts`×4、`checks/engine/_checks-core.ts`×3 等 11 个文件）；登记：否
- 界曹操（caocao_jie） · `caocao_jie_jianxiong`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，你可以获得对你造成伤害的牌和一张本回合进入弃牌堆的牌。
  - 引用：实现 24 处（`src/engine/game-actions/caoying-skills.ts`×6、`src/engine/game-actions/damage-triggers.ts`×6、`src/engine/game-actions/respond-confirm-cases.ts`×5 等 7 个文件）；AI 11 处（`src/engine/ai-damage.ts`×4、`src/engine/ai-respond-helpers.ts`×2、`src/engine/ai-synergy.ts`×2 等 5 个文件）；检查 32 处（`checks/engine/_checks-skills-1.ts`×6、`checks/engine/_checks-shefu.ts`×5、`checks/engine/_checks-core.ts`×4 等 11 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 横槊（caocao_hengshuo）

- 曹操（caocao） · `caocao_hengshuo`（被动技（passive）；回合开始时（on_turn_start）；主公技）
  - 权威描述：主公技，准备阶段，你可以对一名魏势力角色使用一张无距离限制的【杀】
  - 引用：实现 5 处（`src/engine/game-actions/lord-more-skills.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-state.ts`×2、`checks/engine/_skill-confirm-policy.ts`×2、`checks/engine/_checks-ai.ts`×1）；登记：否
- 界曹操（caocao_jie） · `caocao_jie_hengshuo`（被动技（passive）；回合开始时（on_turn_start）；主公技）
  - 权威描述：主公技，准备阶段，你可以对一名魏势力角色使用一张无距离限制的【杀】
  - 引用：实现 6 处（`src/engine/game-actions/lord-more-skills.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 8 处（`checks/engine/_checks-brawl-state.ts`×3、`checks/engine/_checks-skills-1.ts`×2、`checks/engine/_skill-confirm-policy.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

### 清正（caocao_qingzheng）

- 界曹操（caocao_jie） · `caocao_jie_qingzheng`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以弃置手牌中一种花色的所有牌，并观看一名有手牌的其他角色的手牌，弃置其中一种花色的所有牌，若其被弃置的牌数小于你弃置的牌数，你对其造成1点伤害。
  - 引用：实现 13 处（`src/engine/game-actions/options.ts`×7、`src/engine/game-actions/skill-hooks.ts`×3、`src/engine/game-actions/caomao-sp-skills.ts`×1 等 5 个文件）；AI 3 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 15 处（`checks/engine/_checks-skills-1.ts`×7、`checks/engine/_checks-caomao-sp.ts`×4、`checks/engine/_checks-skills-1b.ts`×2 等 5 个文件）；登记：否
- 文本一致性：一致

### 述志（caocao_shuzhi）

- 界曹操（caocao_jie） · `caocao_jie_shuzhi`（被动技（passive）；on_game_start）
  - 权威描述：游戏开始时，你将【清正】或【奸雄】之一修改为限定技。
  - 引用：实现 4 处（`src/engine/game-actions/setup.ts`×2、`src/engine/game-actions/options.ts`×1、`src/engine/game-actions/respond-common.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-skills-1.ts`×5、`checks/engine/_variant-check.ts`×1、`checks/modes/HappyPair/_checks-pair.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 奸雄卖血：受伤后优先拿关键伤害牌（AOE、决斗、连弩、酒杀）；界曹操还能摸一张且拿伤害牌，面对南蛮万箭时若血量健康可主动不出闪，收牌后在自己回合一次性打出。
- 标/界差异：标曹操只能拿造成伤害的牌，被普通杀集火容易收一堆用不掉的杀，需要连弩/距离/丈八蛇矛才好卖；界曹操可选择摸牌或额外获得本回合进入弃牌堆的一张牌，没有进攻牌时优先摸牌找关键牌，受到无实体伤害牌（技能伤害）也能摸牌。
- 清正：出牌阶段开始先看自己手牌花色，弃掉数量最少/最不关键的一色；观看一名有手牌角色的手牌后，弃其数量最多或含桃闪无懈的关键一色。只有自己弃牌数大于对方时才造成1点伤害；自己手牌紧张或要拆的牌含防御时不要硬发动。
- 述志：开局决定主循环——清正用于先手拆牌/直伤，奸雄用于卖血防御；被改为限定技的那一项只留给关键回合，不要开局随意交掉。
- 横槊：主公技，准备阶段可对一名魏势力角色使用无距离限制的杀；优先砍敌方魏将，或与需要受伤的魏将队友配合；无主公位的模式不生效。
- 主公位多利用奸雄刷牌，忠臣可用AOE/杀配合卖血；内奸位可靠卖血蓄牌，回合外不用过度囤防御。

来源：[界曹操技能分析与玩法教学（三国杀十周年）](https://sanguosha.youxi.com/211282862/211290422/211378718.html)、[三国杀界曹操玩法教学（PP助手）](https://wap.pp.cn/news/151978.html)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（曹操、界曹操）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 奸雄**（曹操、界曹操）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **时机 · 横槊**（曹操、界曹操）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **目标 · 横槊**（曹操、界曹操）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **模式 · 横槊**（曹操、界曹操）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。
- **时机 · 清正**（界曹操）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 清正**（界曹操）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 清正**（界曹操）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 述志**（界曹操）：触发时机 on_game_start：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 述志**（界曹操）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 述志**（界曹操）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 曹操（caocao）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wei
- 将池：`classic2013`
- 变体关系：无
- 技能：奸雄（`caocao_jianxiong`）、横槊（`caocao_hengshuo`）

### 界曹操（caocao_jie）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wei
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：界（基武将：曹操（caocao））
- 技能：奸雄（`caocao_jie_jianxiong`）、清正（`caocao_jie_qingzheng`）、述志（`caocao_jie_shuzhi`）、横槊（`caocao_jie_hengshuo`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caocao
```
