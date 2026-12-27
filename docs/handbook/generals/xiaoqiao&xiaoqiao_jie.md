---
schema: 3
id: xiaoqiao
name: 小乔 / 界小乔
status: auto-draft
sourceHash: 30d5610416c72f79dca298e09a3b571129c791d626a8de7eb8504405fdbd3777
---

# 小乔 / 界小乔（xiaoqiao）

## 形态详情

- 技能组：小乔（xiaoqiao）、界小乔（xiaoqiao_jie）
- 定位：辅助 / 受伤补牌
- 合并形态数：2
- 审校优先级：11（变体（界）；长文本技能：天香）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`30d5610416c7`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 小乔（xiaoqiao） | 3 / female / wu | `classic2013`、`balance`、`balance_ext` | 辅助 / 受伤补牌 | 天香、红颜 | auto-draft |
| 界小乔（xiaoqiao_jie） | 3 / female / wu | `brawl` | 辅助 / 受伤补牌 | 天香、红颜 | auto-draft |

### 小乔（xiaoqiao）

- 定位：辅助 / 受伤补牌
- 体力/性别/势力：3 / female / wu
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：天香（`xiaoqiao_tianxiang`）、红颜（`xiaoqiao_hongyan`）

### 界小乔（xiaoqiao_jie）

- 定位：辅助 / 受伤补牌
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：界（基武将：小乔（xiaoqiao））
- 技能：天香（`xiaoqiao_jie_tianxiang`）、红颜（`xiaoqiao_jie_hongyan`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xiaoqiao.json`。

## 技能组与差异

### 天香（xiaoqiao_tianxiang）

- 界小乔（xiaoqiao_jie） · `xiaoqiao_jie_tianxiang`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害时，你可以弃置一张♥牌，防止此伤害并选择一名其他角色，若如此做，你选择一项：1.令其受到伤害来源对其造成的1点伤害，然后其摸X张牌（X为其已损失的体力值，且至多为5）；2.令其失去1点体力，然后其获得你弃置的牌。
  - 引用：实现 21 处（`src/engine/game-actions/xiaoqiao-skills.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×3、`src/engine/game-actions/respond-common.ts`×2 等 12 个文件）；AI 2 处（`src/engine/ai-respond-branches.ts`×1、`src/engine/local-ai.ts`×1）；检查 12 处（`checks/engine/_checks-ai.ts`×4、`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-skills-4b.ts`×2 等 6 个文件）；登记：否
- 小乔（xiaoqiao） · `xiaoqiao_tianxiang`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害时，你可以弃置一张♥手牌并选择一名其他角色。若如此做，你将此伤害转移给该角色，然后其摸X张牌（X为该角色已损失的体力值）。
  - 引用：实现 9 处（`src/engine/game-actions/xiaoqiao-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-common.ts`×1 等 8 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-ai.ts`×4、`checks/engine/_checks-core.ts`×1、`checks/engine/_checks-engine-rules.ts`×1 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 红颜（xiaoqiao_hongyan）

- 小乔（xiaoqiao） · `xiaoqiao_hongyan`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你的♠牌视为♥牌。
  - 引用：实现 5 处（`src/engine/hand-tendency.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/base.ts`×1 等 4 个文件）；AI 3 处（`src/engine/ai-synergy.ts`×2、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-4.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界小乔（xiaoqiao_jie） · `xiaoqiao_jie_hongyan`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你的♠牌视为♥牌。游戏开始时，你选择获得其他男性角色的一个含颜色或花色的技能。
  - 引用：实现 9 处（`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/setup.ts`×2、`src/engine/hand-tendency.ts`×2 等 6 个文件）；AI 3 处（`src/engine/ai-synergy.ts`×2、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-4b.ts`×2、`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-skills-4.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [小乔技能解析与使用技巧（4399手游网）](https://a.4399.cn/gl/35079123_83975.html)
- [2] [小乔使用技巧（三国杀官方社区）](https://club.sanguosha.com/young/forum.php?goto=findpost&mod=redirect&pid=12859206&ptid=700684)

### 天香首要用途是转移伤害

- 优先弹给敌方集火目标，或弹给已损失体力多且能靠摸牌/卖血获益的队友（郭嘉等）。（来源：[1]）

### 不要无脑天香

- 把伤害转给满血敌人通常只让其摸1张，适合配合酒杀补刀；对方残血且有桃或卖血收益时，要算清是否在帮对手过牌。（来源：[1]）

### 红颜

- 黑桃视为红桃，黑桃牌可当红桃牌用于天香，也提高判定为红桃的概率；火攻等需要看花色的场景要记得黑桃会按红桃展示。（来源：[1]）

### 卖血安全线

- 1血时只要手里有红桃手牌也能发动天香挡伤害；体力流失（如张春华）不能发动天香，不要把它当卖血收益。（来源：[1]）

### 形态差异

- 标/界小乔天香结算不同，界小乔可选择令目标失去1体力并获得弃牌，或令其受到来源1点伤害后摸牌；按目标是否卖血将/是否残血选择分支。（来源：[1]）

### 天香

- 天香刷牌优先找残血队友（2体力队友最佳），其次找卖血将、获得牌便能发动技能的队友或手牌利用率高的队友。（来源：[2]）
- 尽量保持红桃手牌过回合；铁索连环可把自己和集火对象连上，配合属性伤害与天香打输出。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（小乔、界小乔）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 天香**（小乔、界小乔）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 天香**（小乔、界小乔）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · 红颜**（小乔、界小乔）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 红颜**（小乔、界小乔）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **代价 · 天香**（界小乔）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **边界 · 天香**（界小乔）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **留牌 · 红颜**（界小乔）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xiaoqiao
```
