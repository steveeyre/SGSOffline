---
schema: 3
id: zhonghui_zu
name: 族钟会
status: auto-draft
sourceHash: 508d2f6135d096ec156ad47ad33967322806b7603a434a02c75dd68905d554ad
---

# 族钟会（zhonghui_zu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：族钟会（zhonghui_zu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：18（变体（族）；长文本技能：迂志；无检查引用：保族）
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`508d2f6135d0`
- 同族其他技能组（技能组不同，不合并）：[界钟会（zhonghui_jie）](../generals/zhonghui_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 迂志**：「迂志」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 迂志**：「迂志」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **卖血安全线 · 挟术**：「挟术」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 挟术**：「挟术」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **使用时机 · 保族**：「保族」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族钟会（zhonghui_zu） | 4 / male / wei | `brawl` | 牌差 / 多摸牌 | 迂志、挟术、保族 | auto-draft |

## 技能组与差异

### 迂志（zhonghui_zu_yuzhi）

- 族钟会（zhonghui_zu） · `zhonghui_zu_yuzhi`（锁定技（locked）；回合开始时（on_turn_start））
  - 权威描述：锁定技，①每轮开始时，你展示一张手牌，标记之并摸 X 张牌（X 为此牌牌名字数）；②每轮结束时，你弃置标记的牌，然后若你本轮使用过的牌数或上一轮因此技能摸的牌数小于 X，你选择一项：1.受到 1 点雷电伤害；2.失去技能“保族”。
  - 引用：实现 5 处（`src/engine/game-actions/skill-hooks.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-3.ts`×1）；登记：否
- 文本一致性：一致

### 挟术（zhonghui_zu_xieshu）

- 族钟会（zhonghui_zu） · `zhonghui_zu_xieshu`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你使用牌造成伤害后，或受到牌造成的伤害后，你可以横置并弃置伤害牌名字数张牌，摸已损失体力值数张牌。若本回合有角色进入过濒死状态，本回合此技能失效。
  - 引用：实现 7 处（`src/engine/game-actions/damage-triggers.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-3.ts`×1）；登记：否
- 文本一致性：一致

### 保族（zhonghui_zu_baozu）

- 族钟会（zhonghui_zu） · `zhonghui_zu_baozu`（限定技（limited）；濒死时（on_dying））
  - 权威描述：限定技，当一名同族角色进入濒死状态时，你可以令其横置并回复 1 点体力。
  - 引用：实现 5 处（`src/engine/game-actions/responses/card-advantage.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/base.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族钟会）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 迂志**（族钟会）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 迂志**（族钟会）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 挟术**（族钟会）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 挟术**（族钟会）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **联动 · 挟术**（族钟会）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **时机 · 保族**（族钟会）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 保族**（族钟会）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 保族**（族钟会）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **联动 · 保族**（族钟会）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **回复 · 保族**（族钟会）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 族钟会（zhonghui_zu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 副标签：防御/团队保护、牌差/爆发式牌差
- 技能：迂志（`zhonghui_zu_yuzhi`）、挟术（`zhonghui_zu_xieshu`）、保族（`zhonghui_zu_baozu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhonghui_zu
```
