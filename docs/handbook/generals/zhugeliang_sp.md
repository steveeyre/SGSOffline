---
schema: 3
id: zhugeliang_sp
name: SP诸葛亮
status: auto-draft
sourceHash: 809b86df41ac6183d574c3d72adbd2ca3666fb4efad2e70c4d555fd36cca0d17
---

# SP诸葛亮（zhugeliang_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP诸葛亮（zhugeliang_sp）
- 定位：特殊
- 合并形态数：1
- 审校优先级：15（特殊/未分类流派；变体（SP））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`809b86df41ac`
- 同族其他技能组（技能组不同，不合并）：[诸葛亮 / 界诸葛亮（zhugeliang）](../generals/zhugeliang&zhugeliang_jie.md)、[势诸葛亮（zhugeliang_shi）](../generals/zhugeliang_shi.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：SP诸葛亮 的定位是「特殊」，通用模板无法推断核心循环与首选打法：请说明主要职责、强势回合、最怕的应对。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP诸葛亮（zhugeliang_sp） | 3 / male / shu | `brawl` | 特殊 | 并驱、燔心 | auto-draft |

## 技能组与差异

### 并驱（zhugeliang_sp_bingqu）

- SP诸葛亮（zhugeliang_sp） · `zhugeliang_sp_bingqu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以与一名其他角色各声明一种普通锦囊牌，然后双方依次将半数手牌（向上取整）当对方声明的牌使用。
  - 引用：实现 2 处（`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/zhugeliang-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-zhugeliang-sp.ts`×1）；登记：否
- 文本一致性：一致

### 燔心（zhugeliang_sp_fanxin）

- SP诸葛亮（zhugeliang_sp） · `zhugeliang_sp_fanxin`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：游戏开始或“燔心”角色死亡后，你可以令一名其他角色获得“狂暴”“无谋”；其回合开始时，你可以移去其至多5个“暴怒”并摸等量的牌。
  - 引用：实现 2 处（`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/zhugeliang-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-zhugeliang-sp.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP诸葛亮）：机制特殊，先逐技能确认发动条件、代价与联动，再用探针/复盘固定规则。
- **时机 · 并驱**（SP诸葛亮）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 燔心**（SP诸葛亮）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 通用逻辑

- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。

## 形态详情

### SP诸葛亮（zhugeliang_sp）

- 定位：特殊
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：SP（基武将：诸葛亮（zhugeliang））
- 技能：并驱（`zhugeliang_sp_bingqu`）、燔心（`zhugeliang_sp_fanxin`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugeliang_sp
```
