---
schema: 3
id: zhongyu_zu
name: 族钟毓
status: auto-draft
sourceHash: 7694293668e869d9ceffbeb70ce59866ba2fa2cb7077424b04839220b4cb4350
---

# 族钟毓（zhongyu_zu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：族钟毓（zhongyu_zu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：11（变体（族））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`7694293668e8`
- 同族其他技能组（技能组不同，不合并）：[钟毓（zhongyu）](../generals/zhongyu.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 捷谏**：「捷谏」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **卖血安全线 · 惶汗**：「惶汗」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 惶汗**：「惶汗」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **使用时机 · 保族**：「保族」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族钟毓（zhongyu_zu） | 3 / male / wei | `brawl` | 牌差 / 多摸牌 | 捷谏、惶汗、保族 | auto-draft |

## 技能组与差异

### 捷谏（zhongyu_zu_jiejian）

- 族钟毓（zhongyu_zu） · `zhongyu_zu_jiejian`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用非装备牌指定目标后，若此牌为你本回合使用的第 X 张牌（X 为此牌牌名字数），你可以令其中一名目标角色摸 X 张牌。
  - 引用：实现 3 处（`src/engine/game-actions/expansion-cards.ts`×2、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-3.ts`×1）；登记：否
- 文本一致性：一致

### 惶汗（zhongyu_zu_huanghan）

- 族钟毓（zhongyu_zu） · `zhongyu_zu_huanghan`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到牌造成的伤害后，你可以摸伤害牌名字数张牌，弃置已损失体力值数张牌。然后若你本回合发动此技能的次数大于 1，你复原技能“保族”。
  - 引用：实现 5 处（`src/engine/game-actions/damage-triggers.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-3.ts`×1）；登记：否
- 文本一致性：一致

### 保族（zhongyu_zu_baozu）

- 族钟毓（zhongyu_zu） · `zhongyu_zu_baozu`（限定技（limited）；濒死时（on_dying））
  - 权威描述：限定技，当一名同族角色进入濒死状态时，你可以令其横置并回复 1 点体力。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-3.ts`×3）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族钟毓）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 捷谏**（族钟毓）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 惶汗**（族钟毓）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 惶汗**（族钟毓）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 保族**（族钟毓）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 保族**（族钟毓）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 保族**（族钟毓）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **联动 · 保族**（族钟毓）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **回复 · 保族**（族钟毓）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 族钟毓（zhongyu_zu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：族（基武将：钟毓（zhongyu））
- 副标签：防御/团队保护、牌差/爆发式牌差
- 技能：捷谏（`zhongyu_zu_jiejian`）、惶汗（`zhongyu_zu_huanghan`）、保族（`zhongyu_zu_baozu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhongyu_zu
```
