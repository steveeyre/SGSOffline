---
schema: 3
id: guotu_jie
name: 界郭图逢纪
status: auto-draft
sourceHash: 102317df6b214457767014dc3f4c4cb6326238c73a85a1e02855adb74592be40
---

# 界郭图逢纪（guotu_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界郭图逢纪（guotu_jie）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`102317df6b21`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 急攻**：「急攻」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **转化优先级 · 饰非**：「饰非」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **代价取舍 · 饰非**：「饰非」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界郭图逢纪（guotu_jie） | 3 / male / qun | `brawl` | 牌差 / 多摸牌 | 急攻、饰非 | auto-draft |

## 技能组与差异

### 急攻（guotu_jigong）

- 界郭图逢纪（guotu_jie） · `guotu_jie_jigong`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以摸至多三张牌，令你本回合的手牌上限等于X（X为你本阶段造成的伤害值），然后此阶段结束时，若X不小于你摸的牌数，你回复1点体力。
  - 引用：实现 7 处（`src/engine/game-actions/respond-skill-activate.ts`×2、`src/engine/turn-action-phase.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 5 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-44.ts`×2、`checks/engine/_checks-skills-4.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：是
- 文本一致性：一致

### 饰非（guotu_shifei）

- 界郭图逢纪（guotu_jie） · `guotu_jie_shifei`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你需要使用或打出【闪】时，你可以令当前回合角色摸一张牌，然后若其手牌不是全场唯一最多，你弃置手牌全场最多的角色一张牌，视为你使用或打出一张【闪】。
  - 引用：实现 4 处（`src/engine/ai-respond/dodge-or-aoe.ts`×1、`src/engine/game-actions/dodge-response.ts`×1、`src/engine/game-actions/respond-batch.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界郭图逢纪）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 急攻**（界郭图逢纪）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 急攻**（界郭图逢纪）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **回复 · 急攻**（界郭图逢纪）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 饰非**（界郭图逢纪）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 饰非**（界郭图逢纪）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 饰非**（界郭图逢纪）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界郭图逢纪（guotu_jie）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：急攻（`guotu_jie_jigong`）、饰非（`guotu_jie_shifei`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guotu_jie
```
