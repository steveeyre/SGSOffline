---
schema: 3
id: sunce
name: 孙策 / 界孙策
status: auto-draft
sourceHash: 4ffffc798758f20a98e102634e9fda92a662f085ce78780850dc3a51dd664a71
---

# 孙策 / 界孙策（sunce）

## 形态详情

- 技能组：孙策（sunce）、界孙策（sunce_jie）
- 定位：防御 / 肉盾
- 合并形态数：2
- 审校优先级：17（主公技模式差异；变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`4ffffc798758`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孙策（sunce） | 4 / male / wu | `classic2013` | 防御 / 肉盾 | 激昂、魂姿、立军 | auto-draft |
| 界孙策（sunce_jie） | 4 / male / wu | `balance`、`balance_ext`、`brawl` | 防御 / 肉盾 | 激昂、魂姿、立军 | auto-draft |

### 孙策（sunce）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wu
- 将池：`classic2013`
- 变体关系：无
- 技能：激昂（`sunce_jiang`）、魂姿（`sunce_hunzi`）、立军（`sunce_lijun`）

### 界孙策（sunce_jie）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wu
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：界（基武将：孙策（sunce））
- 技能：激昂（`sunce_jie_jiang`）、魂姿（`sunce_jie_hunzi`）、立军（`sunce_jie_lijun`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/sunce.json`。

## 技能组与差异

### 激昂（sunce_jiang）

- 孙策（sunce） · `sunce_jiang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【决斗】或红色【杀】指定目标后，或成为【决斗】或红色【杀】的目标后，你可摸一张牌。
  - 引用：实现 8 处（`src/engine/game-actions/skill-core.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/respond-skill-activate.ts`×1 等 5 个文件）；AI 4 处（`src/engine/ai-damage.ts`×1、`src/engine/ai-keep.ts`×1、`src/engine/ai-synergy.ts`×1 等 4 个文件）；检查 2 处（`checks/engine/_checks-skills-1b.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界孙策（sunce_jie） · `sunce_jie_jiang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：①当你使用【决斗】或红色【杀】指定目标后，或成为【决斗】或红色【杀】的目标后，你可以摸一张牌；②当每回合首次有【决斗】和红色【杀】因弃置进入弃牌堆后，你可以失去1点体力并获得之。
  - 引用：实现 17 处（`src/engine/game-actions/skill-core.ts`×6、`src/engine/ai-respond/skill-activate-confirm.ts`×4、`src/engine/game-actions/respond-skill-activate.ts`×2 等 6 个文件）；AI 8 处（`src/engine/ai-damage.ts`×2、`src/engine/ai-keep.ts`×2、`src/engine/ai-synergy.ts`×2 等 4 个文件）；检查 5 处（`checks/engine/_checks-skills-1.ts`×2、`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-skills-1b.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

### 魂姿（sunce_hunzi）

- 孙策（sunce） · `sunce_hunzi`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若你的体力值为1，你减1点体力上限，然后获得技能"英姿"和"英魂"。
  - 引用：实现 2 处（`src/engine/general-playbook.ts`×1、`src/engine/turn-start-phase.ts`×1）；AI 3 处（`src/engine/ai-damage.ts`×1、`src/engine/ai-taunt.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-taunt-profile.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界孙策（sunce_jie） · `sunce_jie_hunzi`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，若你的体力值为1，你加1点体力上限，获得“英姿”和“英魂”，然后你选择一项：1.摸两张牌；2.回复1点体力。
  - 引用：实现 7 处（`src/engine/turn-start-phase.ts`×3、`src/engine/general-playbook.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 6 处（`src/engine/ai-damage.ts`×2、`src/engine/ai-taunt.ts`×2、`src/engine/local-ai.ts`×2）；检查 12 处（`checks/engine/_checks-skills-1.ts`×7、`checks/engine/_skill-confirm-policy.ts`×2、`checks/engine/_variant-text-data.ts`×2 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 立军（sunce_lijun）

- 界孙策（sunce_jie） · `sunce_jie_lijun`（被动技（passive）；使用牌时（on_use_card）；主公技）
  - 权威描述：主公技，其他吴势力角色的出牌阶段限一次，当其使用【杀】结算结束后，其可以将此【杀】交给你并摸一张牌
  - 引用：实现 6 处（`src/engine/game-actions/lord-more-skills.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 6 处（`checks/engine/_checks-brawl-state.ts`×4、`checks/engine/_skill-confirm-policy.ts`×2）；登记：否
- 孙策（sunce） · `sunce_lijun`（被动技（passive）；使用牌时（on_use_card）；主公技）
  - 权威描述：主公技，其他吴势力角色的出牌阶段限一次，当其使用【杀】结算结束后，其可以将此【杀】交给你并摸一张牌
  - 引用：实现 5 处（`src/engine/game-actions/lord-more-skills.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-state.ts`×3、`checks/engine/_skill-confirm-policy.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界孙策前瞻攻略（三国杀移动版官网）](https://www.sanguosha.cn/news-info.html?from=guide&id=136)
- [2] [界孙策技能介绍（三国杀移动版官网）](https://www.sanguosha.cn/index.php/hero-detail-295.html)

### 激昂

- 使用/成为决斗或红色杀目标后可摸1；自己优先使用红杀/决斗触发过牌，回合外被红杀/决斗也能摸；界孙策每回合首次决斗/红杀因弃置进弃牌堆后可失1体力获得之，关键牌可回收，但别为普通牌卖血。（来源：[1]）
- 激昂触发频率一般，不要只靠摸牌，留红杀/决斗主动触发。（来源：[2]）

### 魂姿觉醒

- 准备阶段体力值为1（界孙策根据版本体力≤2/1）时减上限、获得英姿+英魂（界孙策还能摸2或回1）；提前规划卖血/留桃，别在敌方集火时硬卖到1血被秒；觉醒后英姿拉牌差、英魂拆敌方核心或给队友补牌。（来源：[1]）

### 英魂

- 已受伤时准备阶段选一名其他角色，令其摸X弃1或摸1弃X（X=已损失体力）；优先对敌方核心用弃牌分支拆桃/闪/装备，或对缺牌队友用摸牌分支。（来源：[1]）

### 立军

- 主公技，其他吴势力角色出牌阶段限一次，使用杀结算后可把杀交给你并摸1；优先让多刀/连弩吴将传杀给你续连弩；无主公位模式不生效。（来源：[1]）

### 配合与留牌

- 貂蝉离间、关羽/刘备给红杀决斗可刷激昂；怕拆迁和压血线，留桃/闪，红杀/决斗是核心资源。（来源：[1]）

### 形态差异

- 标孙策觉醒更难（1血），界孙策觉醒更易且觉醒后手牌上限更高；非主公位体力上限减少更伤，尽量在主公位选。（来源：[1]）

### 其他要点

- 做主公孙策时，吴势力队友制霸拼点可送牌，但反贼也可能用大点拼走牌；觉醒后可拒绝。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孙策、界孙策）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 激昂**（孙策、界孙策）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 激昂**（孙策、界孙策）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 魂姿**（孙策、界孙策）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 立军**（孙策、界孙策）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 立军**（孙策、界孙策）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **模式 · 立军**（孙策、界孙策）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。
- **次数 · 激昂**（界孙策）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 激昂**（界孙策）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 激昂**（界孙策）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **回复 · 魂姿**（界孙策）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunce
```
