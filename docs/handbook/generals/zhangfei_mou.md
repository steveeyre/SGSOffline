---
schema: 3
id: zhangfei_mou
name: 谋张飞
status: auto-draft
sourceHash: 6159054f6ead0574ba412fd4d5687e6c9658b52331827954690842e017d6a4e3
---

# 谋张飞（zhangfei_mou）

## 形态详情

- 技能组：谋张飞（zhangfei_mou）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`6159054f6ead`
- 同族其他技能组（技能组不同，不合并）：[张飞 / 界张飞（zhangfei）](../generals/zhangfei&zhangfei_jie.md)、[SP张飞（zhangfei_sp）](../generals/zhangfei_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋张飞（zhangfei_mou） | 4 / male / shu | `brawl` | 菜刀 / 多刀 | 咆哮、协击 | auto-draft |

### 谋张飞（zhangfei_mou）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：谋（基武将：张飞（zhangfei））
- 技能：咆哮（`zhangfei_mou_paoxiao`）、协击（`zhangfei_mou_xieji`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhangfei_mou.json`。

## 技能组与差异

### 咆哮（zhangfei_mou_paoxiao）

- 谋张飞（zhangfei_mou） · `zhangfei_mou_paoxiao`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，①你使用【杀】无次数限制；②若你装备了武器牌，你使用【杀】无距离限制。
  - 引用：实现 5 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/card-play.ts`×1、`src/engine/game-actions/coop-new-skills.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-coop-new-generals.ts`×1）；登记：否
- 文本一致性：一致

### 协击（zhangfei_mou_xieji）

- 谋张飞（zhangfei_mou） · `zhangfei_mou_xieji`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以与一名其他角色“协力”。然后你选择其和至多X名其他角色，视为依次对这些角色使用一张普通【杀】（X为协力点数和÷9，向下取整），且你于这些【杀】全部结算完毕后摸造成伤害数张牌。
  - 引用：实现 1 处（`src/engine/game-actions/coop-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-coop-new-generals.ts`×3）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀谋·张飞武将技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/hero-detail-454.html)
- [2] [谋张飞：咆哮怎么输出最赚，伤害最大化技巧（站点：小米游戏中心）](https://test-game.xiaomi.com/viewpoint/1195705742_1796878874885_100)
- [3] [三国杀：谋张飞终于返场，增伤强杀锁技能（站点：旅法师营地）](https://www.iyingdi.com/tz/post/5311195)
- [4] [三国杀谋张飞怎么输出伤害最大（站点：3DM手游）](https://app.3dmgame.com/gl/624917.html)

### 协击

- **转化优先级**：准备阶段与一名其他角色协力，然后选择其和至多X名其他角色（X=协力点数和÷9向下取整），视为依次对这些角色使用一张普通【杀】；这些杀全部结算完毕后摸造成伤害数张牌。（来源：[1]）
- 协击准备阶段选定协力对象，协力成功后选择至多三名角色依次视为出杀，再按杀造成伤害数摸牌；多刀收割后用补牌维持下一轮输出。（来源：[3]）

### 咆哮

- 协击选队友达成协力，免费出多刀并按伤害数补牌；咆哮保证杀无次数限制，装备武器后杀无距离限制，围绕杀储备与协力对象规划回合内多刀。（来源：[1]）
- 谋张飞一轮多刀，协击的免费普通杀与咆哮的无次数杀配合攒输出；先找协力队友保障回合外出杀与补牌，再规划回合内多刀收割。（来源：[4]）

### 协击是续航来源

- 与选定角色（一般是队友）达成协力后，其回合结束阶段可对至多三名角色依次出普通杀，造成伤害后摸等同于伤害数的牌；协力条件较难达成，优先配能稳定凑协力的队友。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋张飞）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 咆哮**（谋张飞）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 咆哮**（谋张飞）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 协击**（谋张飞）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 协击**（谋张飞）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 协击**（谋张飞）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangfei_mou
```
