---
schema: 3
id: xiahoudun
name: 夏侯惇 / 夏侯惇-竞
status: auto-draft
sourceHash: 2aae082a4b949c738fa8e4f7ff4de2e152b3a569ee4c9f9226c699705f11775d
---

# 夏侯惇 / 夏侯惇-竞（xiahoudun）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：夏侯惇（xiahoudun）、夏侯惇-竞（xiahoudun_jing）
- 定位：防御 / 肉盾；辅助 / 条件补牌
- 合并形态数：2
- 审校优先级：11（变体（竞））
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`2aae082a4b94`
- 同族其他技能组（技能组不同，不合并）：[谋夏侯惇（xiahoudun_mou）](../generals/xiahoudun_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「刚烈」上的文本/数值不同（涉及 夏侯惇、夏侯惇-竞）：哪些操作可共用、哪些必须按形态分开？
- [ ] **卖血安全线 · 刚烈**：「刚烈」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 刚烈**：「刚烈」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **给牌目标 · 清俭**：「清俭」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **使用时机 · 清俭**：「清俭」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 夏侯惇（xiahoudun） | 4 / male / wei | `classic2013` | 防御 / 肉盾 | 刚烈 | auto-draft |
| 夏侯惇-竞（xiahoudun_jing） | 4 / male / wei | `balance`、`balance_ext`、`brawl` | 辅助 / 条件补牌 | 刚烈、清俭 | auto-draft |

## 技能组与差异

### 刚烈（xiahoudun_ganglie）

- 夏侯惇（xiahoudun） · `xiahoudun_ganglie`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：你受到1点伤害后，可判定：非♥则伤害来源须弃两张手牌或受1点伤害。
  - 引用：实现 8 处（`src/engine/ai-respond/skill-activate-confirm.ts`×3、`src/engine/game-actions/xiahoudun-skills.ts`×2、`src/engine/game-actions/respond-skill-activate.ts`×1 等 5 个文件）；AI 5 处（`src/engine/ai-damage.ts`×2、`src/engine/ai-respond-helpers.ts`×1、`src/engine/ai-synergy.ts`×1 等 4 个文件）；检查 9 处（`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-skills-1b.ts`×1 等 6 个文件）；登记：否
- 夏侯惇-竞（xiahoudun_jing） · `xiahoudun_jing_ganglie`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到1点伤害后，你可以选择一名其他角色并进行一次判定，若结果为：红色，你对其造成1点伤害；黑色，你弃置其一张牌。
  - 引用：实现 17 处（`src/engine/ai-respond/skill-activate-confirm.ts`×5、`src/engine/game-actions/xiahoudun-skills.ts`×4、`src/engine/game-actions/respond-skill-activate.ts`×2 等 8 个文件）；AI 11 处（`src/engine/ai-damage.ts`×4、`src/engine/ai-respond-helpers.ts`×2、`src/engine/ai-synergy.ts`×2 等 5 个文件）；检查 21 处（`checks/engine/_checks-engine-rules.ts`×10、`checks/engine/_checks-core.ts`×4、`checks/engine/_checks-spec-optional-18.ts`×2 等 7 个文件）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 清俭（xiahoudun_qingjian）

- 夏侯惇-竞（xiahoudun_jing） · `xiahoudun_qingjian`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：每回合限一次，当你于你的摸牌阶段外获得牌后，你可以展示若干张牌并将这些牌交给一名其他角色，然后当前回合角色本回合的手牌上限+X（X为给出的牌包含的类别数）。
  - 引用：实现 6 处（`src/engine/game-actions/xiahoudun-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm-cases.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 12 处（`checks/engine/_checks-skills-25.ts`×9、`checks/engine/_checks-core.ts`×3）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（夏侯惇）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 刚烈**（夏侯惇、夏侯惇-竞）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **结算 · 刚烈**（夏侯惇、夏侯惇-竞）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **定位**（夏侯惇-竞）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **代价 · 刚烈**（夏侯惇-竞）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 刚烈**（夏侯惇-竞）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 清俭**（夏侯惇-竞）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **次数 · 清俭**（夏侯惇-竞）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 清俭**（夏侯惇-竞）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 夏侯惇（xiahoudun）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wei
- 将池：`classic2013`
- 变体关系：无
- 技能：刚烈（`xiahoudun_ganglie`）

### 夏侯惇-竞（xiahoudun_jing）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：4 / male / wei
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：竞（基武将：夏侯惇（xiahoudun））
- 技能：刚烈（`xiahoudun_jing_ganglie`）、清俭（`xiahoudun_qingjian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xiahoudun
```
