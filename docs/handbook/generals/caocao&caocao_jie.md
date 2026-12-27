---
schema: 3
id: caocao
name: 曹操 / 界曹操
status: auto-draft
sourceHash: 47a162549b32c919e963d1ce30a8527cfa058eb3ab0d6a059559c316dc708e10
---

# 曹操 / 界曹操（caocao）

## 形态详情

- 技能组：曹操（caocao）、界曹操（caocao_jie）
- 定位：防御 / 肉盾
- 合并形态数：2
- 审校优先级：19（主公技模式差异；变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`47a162549b32`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 曹操（caocao） | 4 / male / wei | `classic2013` | 防御 / 肉盾 | 奸雄、横槊 | auto-draft |
| 界曹操（caocao_jie） | 4 / male / wei | `balance`、`balance_ext`、`brawl` | 防御 / 肉盾 | 奸雄、清正、述志、横槊 | auto-draft |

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

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/caocao.json`。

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

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界曹操技能分析与玩法教学（三国杀十周年）](https://sanguosha.youxi.com/211282862/211290422/211378718.html)
- [2] [三国杀界曹操玩法教学（PP助手）](https://wap.pp.cn/news/151978.html)

### 奸雄卖血

- 受伤后优先拿关键伤害牌（AOE、决斗、连弩、酒杀）；界曹操还能摸一张且拿伤害牌，面对南蛮万箭时若血量健康可主动不出闪，收牌后在自己回合一次性打出。（来源：[1]）

### 标/界差异

- 标曹操只能拿造成伤害的牌，被普通杀集火容易收一堆用不掉的杀，需要连弩/距离/丈八蛇矛才好卖；界曹操可选择摸牌或额外获得本回合进入弃牌堆的一张牌，没有进攻牌时优先摸牌找关键牌，受到无实体伤害牌（技能伤害）也能摸牌。（来源：[1]）

### 清正

- 出牌阶段开始先看自己手牌花色，弃掉数量最少/最不关键的一色；观看一名有手牌角色的手牌后，弃其数量最多或含桃闪无懈的关键一色。只有自己弃牌数大于对方时才造成1点伤害；自己手牌紧张或要拆的牌含防御时不要硬发动。（来源：[1]）

### 述志

- 开局决定主循环——清正用于先手拆牌/直伤，奸雄用于卖血防御；被改为限定技的那一项只留给关键回合，不要开局随意交掉。（来源：[1]）

### 横槊

- 主公技，准备阶段可对一名魏势力角色使用无距离限制的杀；优先砍敌方魏将，或与需要受伤的魏将队友配合；无主公位的模式不生效。（来源：[1]）

### 奸雄

- 主公位多利用奸雄刷牌，忠臣可用AOE/杀配合卖血；内奸位可靠卖血蓄牌，回合外不用过度囤防御。（来源：[2]）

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

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caocao
```
