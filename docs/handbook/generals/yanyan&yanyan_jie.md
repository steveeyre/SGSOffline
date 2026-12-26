---
schema: 3
id: yanyan
name: 严颜 / 界严颜
status: auto-draft
sourceHash: 6c3d63696d8356d5166045b081a4874a47fba689d01ffde5cd70ea6a3c9be1f0
---

# 严颜 / 界严颜（yanyan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：严颜（yanyan）、界严颜（yanyan_jie）
- 定位：防御 / 肉盾
- 合并形态数：2
- 审校优先级：5（变体（界））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`6c3d63696d83`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「拒战」上的文本/数值不同（涉及 界严颜、严颜）：哪些操作可共用、哪些必须按形态分开？
- [ ] **补牌分配 · 拒战**：「拒战」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 严颜（yanyan） | 4 / male / shu | 未入池 | 防御 / 肉盾 | 拒战 | auto-draft |
| 界严颜（yanyan_jie） | 4 / male / shu | `brawl` | 防御 / 肉盾 | 拒战 | auto-draft |

## 技能组与差异

### 拒战（yanyan_juzhan）

- 界严颜（yanyan_jie） · `yanyan_jie_juzhan`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为其他角色使用【杀】的目标后，你可以与其各摸一张牌，然后其本回合不能再对你使用牌。当你使用【杀】指定目标后，你可以获得其一张牌，然后你本回合不能再对其使用牌。
  - 引用：实现 14 处（`src/engine/game-actions/card-play.ts`×8、`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/respond-skill-activate.ts`×2 等 5 个文件）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 10 处（`checks/engine/_checks-skills-2b.ts`×2、`checks/engine/_checks-spec-optional-16.ts`×2、`checks/engine/_checks-spec-optional-46.ts`×2 等 6 个文件）；登记：否
- 严颜（yanyan） · `yanyan_juzhan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：转换技，阳：当你成为其他角色使用【杀】的目标后，你可以与其各摸一张牌，然后其本回合不能再对你使用牌；阴：当你使用【杀】指定目标后，你可以获得其一张牌，然后你本回合不能再对其使用牌。
  - 引用：实现 8 处（`src/engine/game-actions/card-play.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/conversion-skill.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-spec-optional-16.ts`×2、`checks/engine/_checks-engine-rules.ts`×1、`checks/engine/_checks-skills-4.ts`×1 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（严颜、界严颜）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 拒战**（严颜）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 拒战**（界严颜）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 严颜（yanyan）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / shu
- 将池：未入池
- 变体关系：无
- 技能：拒战（`yanyan_juzhan`）

### 界严颜（yanyan_jie）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：界（基武将：严颜（yanyan））
- 技能：拒战（`yanyan_jie_juzhan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yanyan
```
