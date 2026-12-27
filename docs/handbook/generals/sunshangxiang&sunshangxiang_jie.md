---
schema: 3
id: sunshangxiang
name: 孙尚香 / 界孙尚香
status: auto-draft
sourceHash: 9b11cc961f868ccac58e77ae783a6a11b31feec704d68e7d056192ed16e5f348
---

# 孙尚香 / 界孙尚香（sunshangxiang）

## 形态详情

- 技能组：孙尚香（sunshangxiang）、界孙尚香（sunshangxiang_jie）
- 定位：回复
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`9b11cc961f86`
- 同族其他技能组（技能组不同，不合并）：[SP孙尚香（sunshangxiang_sp）](../generals/sunshangxiang_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孙尚香（sunshangxiang） | 3 / female / wu | `classic2013`、`balance`、`balance_ext` | 回复 | 结姻、枭姬 | auto-draft |
| 界孙尚香（sunshangxiang_jie） | 3 / female / wu | `brawl` | 回复 | 结姻、枭姬 | auto-draft |

### 孙尚香（sunshangxiang）

- 定位：回复
- 体力/性别/势力：3 / female / wu
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：结姻（`sunshangxiang_jieyin`）、枭姬（`sunshangxiang_xiaoji`）

### 界孙尚香（sunshangxiang_jie）

- 定位：回复
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：界（基武将：孙尚香（sunshangxiang））
- 技能：结姻（`sunshangxiang_jie_jieyin`）、枭姬（`sunshangxiang_jie_xiaoji`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/sunshangxiang.json`。

## 技能组与差异

### 结姻（sunshangxiang_jieyin）

- 界孙尚香（sunshangxiang_jie） · `sunshangxiang_jie_jieyin`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择一名男性角色，然后你弃置一张手牌或将一张装备牌置入其装备区。若如此做，你与其之中体力值较高的角色摸一张牌，体力值较低的角色回复1点体力。
  - 引用：实现 12 处（`src/engine/game-actions/skill-use.ts`×9、`src/modes/FightTheLandlord/landlord-draft.ts`×2、`src/modes/Roguelike/roguelike-campaigns.ts`×1）；AI 12 处（`src/engine/local-ai-play.ts`×8、`src/engine/local-ai.ts`×4）；检查 17 处（`checks/engine/_checks-skills-4.ts`×5、`checks/engine/_checks-phase-limit-95.ts`×4、`checks/modes/Roguelike/_selfplay-roguelike.ts`×4 等 6 个文件）；登记：否
- 孙尚香（sunshangxiang） · `sunshangxiang_jieyin`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可弃置两张手牌并选择一名已受伤的男性角色，你与其各回复1点体力。
  - 引用：实现 5 处（`src/engine/game-actions/skill-use.ts`×4、`src/modes/FightTheLandlord/landlord-draft.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×2）；检查 5 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

### 枭姬（sunshangxiang_xiaoji）

- 界孙尚香（sunshangxiang_jie） · `sunshangxiang_jie_xiaoji`（被动技（passive）；on_lose_equip）
  - 权威描述：当你失去装备区里的一张牌后，你可以摸两张牌。
  - 引用：实现 20 处（`src/engine/general-meta.ts`×7、`src/engine/game-actions/base.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×2 等 7 个文件）；AI 10 处（`src/engine/ai-synergy.ts`×6、`src/engine/ai-keep.ts`×2、`src/engine/local-ai.ts`×2）；检查 8 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_variant-text-data.ts`×2、`checks/modes/_checks-oddity.ts`×2 等 5 个文件）；登记：否
- 孙尚香（sunshangxiang） · `sunshangxiang_xiaoji`（被动技（passive）；on_lose_equip）
  - 权威描述：当你失去装备区里的一张牌时，你可摸两张牌。
  - 引用：实现 14 处（`src/engine/general-meta.ts`×7、`src/engine/game-actions/base.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 7 个文件）；AI 5 处（`src/engine/ai-synergy.ts`×3、`src/engine/ai-keep.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/modes/_checks-oddity.ts`×2、`checks/engine/_checks-core.ts`×1 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [孙尚香使用攻略（三国杀官方社区）](https://club.sanguosha.com/thread-11298-1-1.html)
- [2] [界孙尚香玩法介绍（三国杀移动版官网）](https://www.sanguosha.cn/pc/hero-detail-222.html)

### 结姻

- 找已受伤的男性核心/自己，标孙尚香弃1手牌或把装备置入其装备区，体力高者摸1、体力低者回复1；给装备能同时触发枭姬思路（失去装备），但要算清自己防御。（来源：[1]）
- 界孙尚香结姻不依赖装备，弃2手牌回2血（自己和受伤男性），手牌紧张时优先救核心/自己。（来源：[2]）

### 界孙尚香

- 结姻改为弃2张手牌令自己与一名已受伤男性各回复1；优先救残血核心/自己，手牌不够2张时不要强求，别把闪桃全弃掉。（来源：[1]）

### 枭姬

- 失去装备区牌摸2，换装/被拆/主动顶装备都能触发；有装备时先后顺序想清楚——先挂低价值装备再换关键装备，或主动用顺手/过河拆自己装备？不要为摸2拆关键防具送命。（来源：[1]）
- 枭姬摸2后手牌溢出，回合内可先用牌再顶装备，减少弃牌损失。（来源：[2]）

### 留牌

- 4血/3血身板但结姻消耗手牌，回合外保留闪/桃；装备区保持1件可失去的装备，防被拆后断防御。（来源：[1]）

### 配合

- 男性补牌/给装备队友（刘备、鲁肃、孙坚等）可让结姻更稳定；枭姬怕被拆装备，关键防具被集火时先保命。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孙尚香、界孙尚香）：桃与回复优先保证自己/核心队友不进斩杀线，注意手牌上限与溢出。
- **时机 · 结姻**（孙尚香、界孙尚香）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 结姻**（孙尚香、界孙尚香）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 结姻**（孙尚香、界孙尚香）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **回复 · 结姻**（孙尚香、界孙尚香）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 枭姬**（孙尚香、界孙尚香）：触发时机 on_lose_equip：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunshangxiang
```
