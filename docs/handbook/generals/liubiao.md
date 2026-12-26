---
schema: 3
id: liubiao
name: 刘表
status: auto-draft
sourceHash: 1e8c4a37fbab4613ff5e93cac804dcec4d14389adfc0a235b8003f8119f9ed43
---

# 刘表（liubiao）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：刘表（liubiao）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：8
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`1e8c4a37fbab`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/liubiao.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 刘表（liubiao） | 4 / male / qun | `brawl` | 牌差 / 多摸牌 | 自守、宗室 | auto-draft |

## 技能组与差异

### 自守（liubiao_zishou）

- 刘表（liubiao） · `liubiao_zishou`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：出牌阶段，你使用的牌结算结束后，你可以获得牌堆中所有与此牌花色点数均相同的牌。若如此做，本回合你不能对其他角色使用牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/liubiao-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-b23.ts`×4、`checks/engine/_checks-spec-optional.ts`×1）；登记：否
- 文本一致性：一致

### 宗室（liubiao_zongshi）

- 刘表（liubiao） · `liubiao_zongshi`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：回合开始时，你可以防止你本回合造成的伤害，且判定阶段和弃牌阶段的效果改为重铸一张牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/liubiao-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-b23.ts`×1、`checks/engine/_checks-spec-optional.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（刘表）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 自守**（刘表）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 自守**（刘表）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **留牌 · 自守**（刘表）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 宗室**（刘表）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 宗室**（刘表）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **边界 · 宗室**（刘表）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 刘表（liubiao）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：自守（`liubiao_zishou`）、宗室（`liubiao_zongshi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liubiao
```
