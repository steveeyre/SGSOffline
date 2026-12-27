---
schema: 3
id: wangyi
name: 王异 / 界王异
status: auto-draft
sourceHash: 7ef83b6638c208170343c756d331fcea884b32b6f985ce1d7e45da4f4ce1d92b
---

# 王异 / 界王异（wangyi）

## 形态详情

- 技能组：王异（wangyi）、界王异（wangyi_jie）
- 定位：防御 / 肉盾
- 合并形态数：2
- 审校优先级：7（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`7ef83b6638c2`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 王异（wangyi） | 3 / female / wei | `balance`、`balance_ext` | 防御 / 肉盾 | 贞烈、秘计 | auto-draft |
| 界王异（wangyi_jie） | 3 / female / wei | `brawl` | 防御 / 肉盾 | 贞烈、秘计 | auto-draft |

### 王异（wangyi）

- 定位：防御 / 肉盾
- 体力/性别/势力：3 / female / wei
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：贞烈（`wangyi_zhenlie`）、秘计（`wangyi_miji`）

### 界王异（wangyi_jie）

- 定位：防御 / 肉盾
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：界（基武将：王异（wangyi））
- 技能：贞烈（`wangyi_jie_zhenlie`）、秘计（`wangyi_jie_miji`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/wangyi.json`。

## 技能组与差异

### 贞烈（wangyi_zhenlie）

- 界王异（wangyi_jie） · `wangyi_jie_zhenlie`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为其他角色使用【杀】或普通锦囊牌的目标后，你可以失去1点体力，令此牌对你无效，然后你选择一项：1.获得其一张牌；2.于本回合的结束阶段发动一次“秘计”。
  - 引用：实现 29 处（`src/engine/game-actions/respond-confirm.ts`×7、`src/engine/game-actions/card-play-tricks.ts`×5、`src/engine/game-actions/card-play.ts`×5 等 9 个文件）；AI 4 处（`src/engine/local-ai-play-candidates.ts`×2、`src/engine/local-ai.ts`×2）；检查 3 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-zhenlie-aocai.ts`×1）；登记：否
- 王异（wangyi） · `wangyi_zhenlie`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为其他角色使用【杀】或普通锦囊牌的目标后，你可以失去1点体力，令此牌对你无效，然后你弃置其一张牌。
  - 引用：实现 13 处（`src/engine/game-actions/respond-confirm.ts`×3、`src/engine/game-actions/card-play-tricks.ts`×2、`src/engine/game-actions/card-play.ts`×2 等 8 个文件）；AI 2 处（`src/engine/local-ai-play-candidates.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zhenlie-aocai.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

### 秘计（wangyi_miji）

- 界王异（wangyi_jie） · `wangyi_jie_miji`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以摸X张牌（X为你已损失的体力值），然后可以将至多等量的牌交给其他角色。
  - 引用：实现 13 处（`src/engine/turn-end-phase.ts`×4、`src/engine/activation-preselect.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 9 个文件）；AI 3 处（`src/engine/ai-damage.ts`×2、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-preselect-four.ts`×1、`checks/engine/_checks-spec-optional-2.ts`×1）；登记：否
- 王异（wangyi） · `wangyi_miji`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以摸X张牌（X为你已损失的体力值），然后可以将等量的手牌交给其他角色。
  - 引用：实现 13 处（`src/engine/turn-end-phase.ts`×4、`src/engine/activation-preselect.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 9 个文件）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-preselect-four.ts`×1、`checks/engine/_checks-spec-optional-2.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [新武将系列——界王异（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?filter=author&mod=viewthread&orderby=dateline&tid=1742640)
- [2] [三国杀界·王异技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/hero-detail-136.html)

### 形态差异

- 标王异贞烈为失1点体力令此牌对你无效，然后弃置其一张牌；界王异贞烈为失1点体力无效后，二选一：获得其一张牌，或本回合结束阶段发动一次秘计（可叠加多次）。（来源：[1]）

### 贞烈

- **卖血安全线**：贞烈以体力流失为代价，3血将；血量低、手里无桃时不要硬贞烈，防不住延时锦囊（乐不思蜀、兵粮寸断）。（来源：[1]）
- **代价取舍**：第一滴血一般选获得使用者一张牌；使用者无牌时再选结束阶段秘计；手里没防御牌选拿牌，有防御牌可选秘计叠加。（来源：[1]）
- 贞烈可主动放弃防御化解高伤害杀和关键锦囊，同时打击敌人；适当保持较低体力，才能触发秘计调整手牌并把牌分给队友。（来源：[2]）

### 秘计

- 结束阶段摸X张牌（X为已损失体力值），然后可将等量/至多等量手牌交给其他角色；体力越低摸牌越多，牌优先补残血或缺牌队友。（来源：[1]）
- **给牌目标**：交给队友的牌挑关键牌（桃、闪、无懈、关键装备），自己保留防御；秘计可配合贞烈的界版多次触发，一轮内叠多次秘计摸牌可观。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（王异、界王异）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 贞烈**（王异、界王异）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 贞烈**（王异）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 贞烈**（王异、界王异）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **边界 · 贞烈**（王异、界王异）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 秘计**（王异、界王异）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangyi
```
