---
schema: 3
id: liyixiejing
name: 李异谢旌
status: auto-draft
sourceHash: c1cda7287058cc9a1a705d243a93b906ecb78ff9efa853d8f10b0c1737581be6
---

# 李异谢旌（liyixiejing）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：李异谢旌（liyixiejing）
- 定位：直伤 / 决斗
- 合并形态数：1
- 审校优先级：2
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`c1cda7287058`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/liyixiejing.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 李异谢旌（liyixiejing） | 4 / male / wu | `brawl` | 直伤 / 决斗 | 斗阵 | auto-draft |

## 技能组与差异

### 斗阵（liyixiejing_douzhen）

- 李异谢旌（liyixiejing） · `liyixiejing_douzhen`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：转换技，锁定技，你的回合内，阳：你的黑色基本牌只能当【决斗】使用，且使用时获得目标一张牌；阴：你的红色基本牌只能当【杀】使用或打出，且使用时无次数限制。
  - 引用：实现 4 处（`src/engine/conversion-skill.ts`×1、`src/engine/game-actions/generals-shared.ts`×1、`src/engine/game-actions/liyixiejing-skills.ts`×1 等 4 个文件）；AI 2 处（`src/engine/local-ai-play-candidates.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-generals-shared.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（李异谢旌）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **机制 · 斗阵**（李异谢旌）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 斗阵**（李异谢旌）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。

## 形态详情

### 李异谢旌（liyixiejing）

- 定位：直伤 / 决斗
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：斗阵（`liyixiejing_douzhen`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liyixiejing
```
