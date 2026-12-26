---
schema: 3
id: chenzhi
name: 陈祗
status: auto-draft
sourceHash: 82249579f093df8f539c55e2195047474987040061ba21630867ad2c235f7d43
---

# 陈祗（chenzhi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：陈祗（chenzhi）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：8（长文本技能：仇隙）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`82249579f093`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 仇隙**：「仇隙」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **转化优先级 · 仇隙**：「仇隙」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 陈祗（chenzhi） | 3 / male / shu | `brawl` | 牌差 / 多摸牌 | 权势、仇隙 | auto-draft |

## 技能组与差异

### 权势（chenzhi_quanshi）

- 陈祗（chenzhi） · `chenzhi_quanshi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：转换技，当你使用牌时，你可以：阳：摸此牌名字数张牌，令此牌不可响应，若此牌未造成伤害则此技能本回合失效；阴：弃此牌名字数张牌，令此牌不可响应，若此牌造成伤害则此技能本回合失效。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/conversion-skill.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-five-new-generals.ts`×1）；登记：否
- 文本一致性：一致

### 仇隙（chenzhi_chouxi）

- 陈祗（chenzhi） · `chenzhi_chouxi`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，你可视为使用一张无次数限制的牌名字数至多为X的伤害牌（X为本轮此技能发动的次数）。当你弃置手牌后，若弃置手牌数大于当前你剩余手牌数，你随机获得一张牌名字数至多为X的伤害牌且此牌使用无次数限制。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-five-new-generals.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（陈祗）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 权势**（陈祗）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 仇隙**（陈祗）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 仇隙**（陈祗）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 仇隙**（陈祗）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 陈祗（chenzhi）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：权势（`chenzhi_quanshi`）、仇隙（`chenzhi_chouxi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chenzhi
```
