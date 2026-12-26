---
schema: 3
id: zhangfei_mou
name: 谋张飞
status: auto-draft
sourceHash: 4f8b1340816ebe30f054aee4e369af484320b80628599fdcb5f616c6a41b1511
---

# 谋张飞（zhangfei_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋张飞（zhangfei_mou）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`4f8b1340816e`
- 同族其他技能组（技能组不同，不合并）：[张飞 / 界张飞（zhangfei）](../generals/zhangfei&zhangfei_jie.md)、[SP张飞（zhangfei_sp）](../generals/zhangfei_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 协击**：「协击」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋张飞（zhangfei_mou） | 4 / male / shu | `brawl` | 菜刀 / 多刀 | 咆哮、协击 | auto-draft |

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

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋张飞）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 咆哮**（谋张飞）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 咆哮**（谋张飞）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 协击**（谋张飞）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 协击**（谋张飞）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 协击**（谋张飞）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。

## 形态详情

### 谋张飞（zhangfei_mou）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：谋（基武将：张飞（zhangfei））
- 技能：咆哮（`zhangfei_mou_paoxiao`）、协击（`zhangfei_mou_xieji`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangfei_mou
```
