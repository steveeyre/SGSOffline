---
schema: 3
id: zhangliao_shen
name: 神张辽
status: auto-draft
sourceHash: b71d6341ec132e311932af59c3dc502a1f8e8f0d1b2d69b19e22a2b22ac5f50c
---

# 神张辽（zhangliao_shen）

## 形态详情

- 技能组：神张辽（zhangliao_shen）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：12（变体（神）；无检查引用：止啼）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：10 条操作逻辑
- 本文件源哈希：`b71d6341ec13`
- 同族其他技能组（技能组不同，不合并）：[张辽 / 界张辽（zhangliao）](../generals/zhangliao&zhangliao_jie.md)、[谋张辽（zhangliao_mou）](../generals/zhangliao_mou.md)、[闪张辽（zhangliao_shan）](../generals/zhangliao_shan.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 神张辽（zhangliao_shen） | 4 / male / wei | `brawl` | 控制 / 减少手牌 | 猝袭、夺锐、止啼 | auto-draft |

### 神张辽（zhangliao_shen）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：神（基武将：张辽（zhangliao））
- 技能：猝袭（`zhangliao_shen_cuxi`）、夺锐（`zhangliao_shen_duorui`）、止啼（`zhangliao_shen_zhiti`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhangliao_shen.json`。

## 技能组与差异

### 猝袭（zhangliao_shen_cuxi）

- 神张辽（zhangliao_shen） · `zhangliao_shen_cuxi`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：其他角色的回合开始时，你可以弃置一张牌，令其选择一项：1.跳过本回合的下个摸牌阶段并令你摸两张牌；2.受到1点伤害。
  - 引用：实现 6 处（`src/engine/game-actions/huanjie-skills.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-preselect-three.ts`×2、`checks/engine/_checks-spec-optional-44.ts`×2、`checks/engine/_checks-ai-b.ts`×1 等 5 个文件）；登记：否
- 文本一致性：一致

### 夺锐（zhangliao_shen_duorui）

- 神张辽（zhangliao_shen） · `zhangliao_shen_duorui`（锁定技（locked）；on_damage_dealt）
  - 权威描述：锁定技，当你对其他角色造成伤害时，你废除其一个装备栏直到你的下个出牌阶段开始。
  - 引用：实现 8 处（`src/engine/game-actions/huanjie-skills.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/damage-triggers.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-zhangliao-shen.ts`×4、`checks/engine/_checks-ai-b.ts`×1、`checks/repo/_skill-text-lock-check.ts`×1）；登记：否
- 文本一致性：一致

### 止啼（zhangliao_shen_zhiti）

- 神张辽（zhangliao_shen） · `zhangliao_shen_zhiti`（锁定技（locked）；摸牌阶段（on_draw_cards））
  - 权威描述：锁定技，①摸牌阶段，你多摸X张牌（X为场上被废除的装备栏数，至多为5）；②其他角色的弃牌阶段结束时，若其有被废除的装备栏，你弃置其区域内的等量张牌。
  - 引用：实现 2 处（`src/engine/turn-discard-phase.ts`×1、`src/engine/turn-phase-flow.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [神张辽猝袭夺锐止啼条目（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E5%BC%A0%E8%BE%BD)
- [2] [神张辽夺锐猝袭威成止啼武将攻略（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mobile=no&mod=viewthread&ordertype=1&tid=2336637)

### 猝袭

- 其他角色的回合开始时，可以弃置一张牌，令其选择一项：1.跳过本回合的下个摸牌阶段并令你摸两张牌；2.受到 1 点伤害。（来源：[1]）
- **代价取舍**：手牌紧张、缺过牌时选选项 1，既压制对手发育又自摸两张补牌差；对手血厚且无其他过牌手段时，选项 2 直接压血线。（来源：[1]）
- **卖血安全线**：猝袭要主动弃一张牌发动，回合外留闪桃无懈；残血回合不要为了压对手硬交掉防御牌。（来源：[1]）

### 夺锐

- 锁定技，当你对其他角色造成伤害时，废除其一个装备栏直到你的下个出牌阶段开始。（来源：[1]）
- 止啼摸牌阶段多摸牌随被废除装备栏数增长；夺锐造成伤害即废栏，优先集火带关键防具、武器的敌方核心。（来源：[2]）

### 止啼

- 锁定技，①摸牌阶段多摸 X 张牌（X 为场上被废除的装备栏数，至多为 5）；②其他角色的弃牌阶段结束时，若其有被废除的装备栏，你弃置其区域内的等量张牌。（来源：[1]）
- **代价取舍**：止啼摸牌数随废除装备栏增长；先打伤害废掉敌方武器/防具/坐骑栏，再用弃牌阶段结束的等量拆牌拆掉其区域内关键牌。（来源：[1]）
- **补牌分配**：止啼拆牌优先指向敌方手牌、装备区的关键牌；被废除栏数越多，回合结束能拆的牌越多，配合夺锐持续滚起牌差。（来源：[1]）
- 止啼②在其他角色弃牌阶段结束时结算等量拆牌；手牌与装备区牌优先拆敌方下一轮输出牌。（来源：[2]）

### 猝袭在任意其他角色回合开始时发动

- 跳过摸牌阶段可同步自己摸两张，稳定赚牌差，对缺乏过牌手段的武将限制很大；受伤选项直接压低血线。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（神张辽）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 猝袭**（神张辽）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **代价 · 猝袭**（神张辽）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · 夺锐**（神张辽）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **机制 · 止啼**（神张辽）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 止啼**（神张辽）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangliao_shen
```
