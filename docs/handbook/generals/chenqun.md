---
schema: 3
id: chenqun
name: 界陈群
status: auto-draft
sourceHash: 743823e44e51b3921abfae6a20ec4fadde78be3bffb955be6587d3558d6ded23
---

# 界陈群（chenqun）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界陈群（chenqun）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：13（变体（界）；长文本技能：品第）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`743823e44e51`
- 同族其他技能组（技能组不同，不合并）：[族陈群（chenqun_zu）](../generals/chenqun_zu.md)、[SP陈群（chenqun_sp）](../generals/chenqun_sp.md)、[势陈群（chenqun_shi）](../generals/chenqun_shi.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 品第**：「品第」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **发动时机 · 品第**：「品第」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 法恩**：「法恩」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界陈群（chenqun） | 3 / male / wei | `brawl` | 辅助 / 条件补牌 | 品第、法恩 | auto-draft |

## 技能组与差异

### 品第（chenqun_pindi）

- 界陈群（chenqun） · `chenqun_pindi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以弃置一张牌并选择一名角色（每种类别的牌每回合限一次，每名角色每阶段限一次），令其摸X张牌或令其弃置X张牌（X为本回合此技能发动次数）。若其已受伤且你未横置/已横置，你横置/重置武将牌。
  - 引用：实现 3 处（`src/engine/game-actions/card-play-tail.ts`×1、`src/engine/game-actions/skill-use.ts`×1、`src/engine/skill-max-uses.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-4b.ts`×4、`checks/engine/_checks-skills-4.ts`×1）；登记：否
- 文本一致性：一致

### 法恩（chenqun_faen）

- 界陈群（chenqun） · `chenqun_faen`（被动技（passive）；on_hp_changed）
  - 权威描述：当一名角色翻面或横置后，你可以令其摸一张牌
  - 引用：实现 9 处（`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/game-actions/respond-tail.ts`×2 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-brawl-state.ts`×3、`checks/engine/_checks-ai-b.ts`×2、`checks/engine/_checks-brawl-defs.ts`×2 等 5 个文件）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界陈群）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 品第**（界陈群）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 品第**（界陈群）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 品第**（界陈群）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **联动 · 品第**（界陈群）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **时机 · 法恩**（界陈群）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 法恩**（界陈群）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **联动 · 法恩**（界陈群）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界陈群（chenqun）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：牌差/爆发式牌差
- 技能：品第（`chenqun_pindi`）、法恩（`chenqun_faen`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chenqun
```
