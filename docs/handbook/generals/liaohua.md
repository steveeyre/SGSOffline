---
schema: 3
id: liaohua
name: 廖化
status: auto-draft
sourceHash: bcdbedba50095472e850d6eb810d491df8eb8b749f505e6af51eb9f1b8612f17
guideCovers: ["定位与运行逻辑","卖血安全线·当先","转化优先级·伏枥"]
---

# 廖化（liaohua）

## 形态详情

- 技能组：廖化（liaohua）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`bcdbedba5009`

- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：当先（`liaohua_dangxian`）、伏枥（`liaohua_fuxi`）
- 审校状态：auto-draft

## 技能组与差异

### 当先（liaohua_dangxian）

- 廖化（liaohua） · `liaohua_dangxian`（锁定技（locked）；回合开始时（on_turn_start））
  - 权威描述：锁定技，回合开始时，你选择并执行除结束阶段和准备阶段外两个不同的阶段，若你选择的阶段相邻，你失去1点体力。
  - 引用：实现 1 处（`src/engine/game-actions/liaohua-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-offense-25.ts`×2、`checks/engine/_checks-brawl-phase.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 伏枥（liaohua_fuxi）

- 廖化（liaohua） · `liaohua_fuxi`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备/结束阶段，你可以与一名其他角色交换手中的【闪】/【杀】，交换完后，手牌数少的角色可以视为对手牌数多的角色使用一张【决斗】。
  - 引用：实现 1 处（`src/engine/game-actions/liaohua-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [蜀汉先锋廖化武将攻略（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?filter=heat&mod=viewthread&orderby=heats&tid=171311)

### 当先

- 回合开始时选择除准备、结束外两个不同阶段执行；优先选不相邻的两个阶段，避免白白失去1点体力；需要过牌和出牌收益时优先摸牌阶段与出牌阶段。（来源：[1]）
- 当先卖血安全线：血量健康时相邻阶段失1血可接受；低血线、对面有集火时不要硬选相邻阶段卖血，优先用不相邻组合保血。（来源：[1]）

### 伏枥

- **定位与运行逻辑**：4血蜀将，靠回合开始时自选两个阶段拿节奏，再用伏枥交换杀/闪并触发决斗；核心循环是先保手里的杀闪作为伏枥素材，再按阶段选择组织输出。（来源：[1]）
- 准备/结束阶段与一名其他角色交换手中的闪/杀，优先找手牌多、手里握有杀闪的角色；交换后手牌少的一方可视为对牌多的一方使用决斗，注意自己换完后手少会被决斗。（来源：[1]）
- 伏枥素材优先级：只拿杀、闪去交换；桃、无懈、装备等关键牌保留，不要为了换牌把防御裸掉。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（廖化）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **机制 · 当先**（廖化）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 当先**（廖化）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **时机 · 伏枥**（廖化）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 伏枥**（廖化）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liaohua
```
