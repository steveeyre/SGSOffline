---
schema: 3
id: xujing_sp
name: SP许靖
status: auto-draft
sourceHash: d2ad1102a8bb9ea5f1a5e0c91f7e590571cfed4a589d52d358b48dfcc9e07dac
---

# SP许靖（xujing_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP许靖（xujing_sp）
- 定位：辅助 / 主动补牌
- 合并形态数：1
- 审校优先级：9（变体（SP）；长文本技能：赏誉）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`d2ad1102a8bb`
- 同族其他技能组（技能组不同，不合并）：[许靖（xujing）](../generals/xujing.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 赏誉**：「赏誉」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **卖血安全线 · 才瑕**：「才瑕」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 才瑕**：「才瑕」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP许靖（xujing_sp） | 3 / male / shu | `brawl` | 辅助 / 主动补牌 | 赏誉、才瑕 | auto-draft |

## 技能组与差异

### 赏誉（xujing_sp_shangyu）

- SP许靖（xujing_sp） · `xujing_sp_shangyu`（锁定技（locked）；on_game_start）
  - 权威描述：锁定技，游戏开始时，你获得一张【杀】并标记之，然后将之交给一名角色：1.当一名角色使用此【杀】造成伤害后，你与其各摸一张牌；2.当此【杀】进入弃牌堆后，你将之交给一名本回合未以此法获得过此【杀】的角色。
  - 引用：实现 3 处（`src/engine/game-actions/xujing-sp-skills.ts`×3）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-4b.ts`×1）；登记：否
- 文本一致性：一致

### 才瑕（xujing_sp_caixia）

- SP许靖（xujing_sp） · `xujing_sp_caixia`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你造成或受到伤害后，你可以摸至多X张牌（X为游戏人数且至多为5），此技能失效直到你之后累计使用等量张牌。
  - 引用：实现 3 处（`src/engine/game-actions/xujing-sp-skills.ts`×3）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-4b.ts`×3）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP许靖）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **机制 · 赏誉**（SP许靖）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 才瑕**（SP许靖）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### SP许靖（xujing_sp）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：SP（基武将：许靖（xujing））
- 技能：赏誉（`xujing_sp_shangyu`）、才瑕（`xujing_sp_caixia`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xujing_sp
```
