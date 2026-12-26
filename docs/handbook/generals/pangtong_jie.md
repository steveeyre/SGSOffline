---
schema: 3
id: pangtong_jie
name: 界庞统
status: auto-draft
sourceHash: 08c2b9eb8fc98373a8517b2423ab62f0a2f07bfa98415eb94e596f33c7582e6b
---

# 界庞统（pangtong_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界庞统（pangtong_jie）
- 定位：直伤 / 属性传导
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`08c2b9eb8fc9`
- 同族其他技能组（技能组不同，不合并）：[SP庞统（pangtong_sp）](../generals/pangtong_sp.md)、[神庞统（pangtong_shen）](../generals/pangtong_shen.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 连环**：「连环」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **使用时机 · 涅槃**：「涅槃」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **补牌分配 · 涅槃**：「涅槃」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界庞统（pangtong_jie） | 3 / male / shu | `brawl` | 直伤 / 属性传导 | 连环、涅槃 | auto-draft |

## 技能组与差异

### 连环（pangtong_lianhuan）

- 界庞统（pangtong_jie） · `pangtong_jie_lianhuan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可以将一张手牌当【铁索连环】使用或重铸。每回合限一次，一名角色首次对连环状态的目标使用牌时，你可以为此牌增加任意名处于连环状态的目标。
  - 引用：实现 9 处（`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/general-meta.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 7 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-1b.ts`×2、`checks/engine/_checks-spec-optional-25.ts`×2）；登记：否
- 文本一致性：一致

### 涅槃（pangtong_niepan）

- 界庞统（pangtong_jie） · `pangtong_jie_niepan`（限定技（limited）；濒死时（on_dying））
  - 权威描述：限定技，出牌阶段或你处于濒死状态时，你可以弃置你区域里所有的牌，摸三张牌，将体力值回复至3点，复原武将牌，并获得技能“覆火”。
  - 引用：实现 9 处（`src/engine/game-actions/pangtong-skills.ts`×3、`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 6 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-skills-1b.ts`×7）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界庞统）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 连环**（界庞统）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 连环**（界庞统）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **联动 · 连环**（界庞统）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **时机 · 涅槃**（界庞统）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 涅槃**（界庞统）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 涅槃**（界庞统）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **代价 · 涅槃**（界庞统）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **回复 · 涅槃**（界庞统）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界庞统（pangtong_jie）

- 定位：直伤 / 属性传导
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：连环（`pangtong_jie_lianhuan`）、涅槃（`pangtong_jie_niepan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=pangtong_jie
```
