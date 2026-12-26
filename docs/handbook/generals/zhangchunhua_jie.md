---
schema: 3
id: zhangchunhua_jie
name: 界张春华
status: auto-draft
sourceHash: 59fb8ab0719b736f617b41bcf1cbaf0526cd76652898bcf1378cc66461f405dc
---

# 界张春华（zhangchunhua_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界张春华（zhangchunhua_jie）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`59fb8ab0719b`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 绝情**：「绝情」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 绝情**：「绝情」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 伤逝**：「伤逝」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **转化优先级 · 翦灭**：「翦灭」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 翦灭**：「翦灭」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界张春华（zhangchunhua_jie） | 3 / female / wei | `brawl` | 防御 / 肉盾 | 绝情、伤逝、翦灭 | auto-draft |

## 技能组与差异

### 绝情（zhangchunhua_jueqing）

- 界张春华（zhangchunhua_jie） · `zhangchunhua_jueqing`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：每当你造成或受到伤害后，你可以弃置伤害来源和受伤害角色各一张牌。
  - 引用：实现 4 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/zhangchunhua-skills.ts`×1、`src/engine/general-meta.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-skills-4.ts`×1）；登记：否
- 文本一致性：一致

### 伤逝（zhangchunhua_shangshi）

- 界张春华（zhangchunhua_jie） · `zhangchunhua_shangshi`（被动技（passive）；on_hp_changed）
  - 权威描述：当你的手牌数小于X时，你可以将手牌摸至X张（X为你已损失的体力值）。
  - 引用：实现 20 处（`src/engine/general-meta.ts`×10、`src/engine/game-actions/damage-triggers.ts`×3、`src/engine/turn-discard-phase.ts`×3 等 7 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 12 处（`checks/engine/_checks-engine-rules.ts`×9、`checks/modes/_checks-oddity.ts`×3）；登记：否
- 文本一致性：一致

### 翦灭（zhangchunhua_jianmie）

- 界张春华（zhangchunhua_jie） · `zhangchunhua_jianmie`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以与一名其他角色同时在红色或黑色中选择一种颜色，你与其各弃置此颜色的所有手牌，然后弃牌数较多的角色视为对弃牌数较少的角色使用一张【决斗】。
  - 引用：实现 7 处（`src/engine/game-actions/skill-use.ts`×5、`src/engine/game-actions/options.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 7 处（`src/engine/ai-play-skill-offers.ts`×5、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai-b.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界张春华）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 绝情**（界张春华）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 绝情**（界张春华）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 伤逝**（界张春华）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 翦灭**（界张春华）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 翦灭**（界张春华）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 翦灭**（界张春华）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 翦灭**（界张春华）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 翦灭**（界张春华）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界张春华（zhangchunhua_jie）

- 定位：防御 / 肉盾
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：绝情（`zhangchunhua_jueqing`）、伤逝（`zhangchunhua_shangshi`）、翦灭（`zhangchunhua_jianmie`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangchunhua_jie
```
