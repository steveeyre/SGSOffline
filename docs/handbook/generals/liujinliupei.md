---
schema: 3
id: liujinliupei
name: 刘衿刘佩
status: auto-draft
sourceHash: f715451e06b31df4019558f250812b9d32a685f7a3bb4e4ea1f832fa4f93c8e1
---

# 刘衿刘佩（liujinliupei）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：刘衿刘佩（liujinliupei）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：8
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`f715451e06b3`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 契心**：「契心」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **使用时机 · 纠思**：「纠思」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **转化优先级 · 纠思**：「纠思」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 刘衿刘佩（liujinliupei） | 3 / female / wu | `brawl` | 牌差 / 多摸牌 | 契心、纠思 | auto-draft |

## 技能组与差异

### 契心（liujinliupei_qixin）

- 刘衿刘佩（liujinliupei） · `liujinliupei_qixin`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每回合限两次，当你不因此技能而使用一张基本牌/一次性摸两张牌时，你可以摸两张牌/使用一张基本牌。
  - 引用：实现 7 处（`src/engine/game-actions/liujinliupei-skills.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-4b.ts`×1、`checks/engine/_skill-confirm-policy.ts`×1）；登记：否
- 文本一致性：一致

### 纠思（liujinliupei_jiusi）

- 刘衿刘佩（liujinliupei） · `liujinliupei_jiusi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每回合限一次，你可以翻面，视为使用一张基本牌。
  - 引用：实现 2 处（`src/engine/game-actions/liujinliupei-skills.ts`×2）；AI 4 处（`src/engine/local-ai-play-tail.ts`×3、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-30.ts`×1、`checks/engine/_checks-skills-4b.ts`×1）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（刘衿刘佩）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 契心**（刘衿刘佩）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 契心**（刘衿刘佩）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 纠思**（刘衿刘佩）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 纠思**（刘衿刘佩）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 纠思**（刘衿刘佩）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **结算 · 纠思**（刘衿刘佩）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 刘衿刘佩（liujinliupei）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：无
- 技能：契心（`liujinliupei_qixin`）、纠思（`liujinliupei_jiusi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liujinliupei
```
