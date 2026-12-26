---
schema: 3
id: xunshuang_zu
name: 族荀爽
status: auto-draft
sourceHash: 6483bc770db45ccb967cabbb51d1c48c8c0d9ff7f7a0fc13393fb5040b31ce36
---

# 族荀爽（xunshuang_zu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：族荀爽（xunshuang_zu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：17（变体（族））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`6483bc770db4`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 耽道**：「耽道」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **卖血安全线 · 蹈节**：「蹈节」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族荀爽（xunshuang_zu） | 3 / male / qun | `brawl` | 牌差 / 多摸牌 | 佯疾、耽道、清励、蹈节 | auto-draft |

## 技能组与差异

### 佯疾（xunshuang_zu_banji）

- 族荀爽（xunshuang_zu） · `xunshuang_zu_banji`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，或你已损体力值变化过的阶段结束时，你可以使用一张牌。若此牌未造成伤害，你可以将一张牌当做【乐不思蜀】对当前回合角色使用。
  - 引用：实现 3 处（`src/engine/game-actions/zu-xun-lu-skills.ts`×3）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-brawl-phase.ts`×1）；登记：否
- 文本一致性：一致

### 耽道（xunshuang_zu_dandao）

- 族荀爽（xunshuang_zu） · `xunshuang_zu_dandao`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，每名角色首次判定后，你的体力上限 +1。
  - 引用：实现 1 处（`src/engine/game-actions/judge-extra-hooks.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 清励（xunshuang_zu_qingli）

- 族荀爽（xunshuang_zu） · `xunshuang_zu_qingli`（锁定技（locked）；回合结束时（on_turn_end））
  - 权威描述：锁定技，每回合结束时，你将手牌摸至已损失体力值（至多摸至 5）。
  - 引用：实现 1 处（`src/engine/game-actions/zu-xun-lu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 蹈节（xunshuang_zu_daojie）

- 族荀爽（xunshuang_zu） · `xunshuang_zu_daojie`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你每回合第一次使用非伤害普通锦囊牌结算结束后，你选择一项：1.失去 1 点体力；2.失去一个锁定技。然后令一名同族角色获得此牌。
  - 引用：实现 1 处（`src/engine/game-actions/options.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-brawl-phase.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族荀爽）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 佯疾**（族荀爽）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **机制 · 耽道**（族荀爽）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 耽道**（族荀爽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 耽道**（族荀爽）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **机制 · 清励**（族荀爽）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 清励**（族荀爽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 蹈节**（族荀爽）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 蹈节**（族荀爽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 族荀爽（xunshuang_zu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 技能：佯疾（`xunshuang_zu_banji`）、耽道（`xunshuang_zu_dandao`）、清励（`xunshuang_zu_qingli`）、蹈节（`xunshuang_zu_daojie`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xunshuang_zu
```
