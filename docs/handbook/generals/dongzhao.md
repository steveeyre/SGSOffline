---
schema: 3
id: dongzhao
name: 董昭
status: auto-draft
sourceHash: 0dfbc089e9ffc98cf116b3baa2ace9b1be3dfec503b06c149fe9c3ea20f4c657
---

# 董昭（dongzhao）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：董昭（dongzhao）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`0dfbc089e9ff`
- 同族其他技能组（技能组不同，不合并）：[SP董昭（dongzhao_sp）](../generals/dongzhao_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 妙略**：「妙略」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 妙略**：「妙略」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **使用时机 · 迎驾**：「迎驾」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **补牌分配 · 迎驾**：「迎驾」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 董昭（dongzhao） | 4 / male / wei | `brawl` | 控制 / 减少手牌 | 妙略、迎驾 | auto-draft |

## 技能组与差异

### 妙略（dongzhao_miaolue）

- 董昭（dongzhao） · `dongzhao_miaolue`（被动技（passive）；on_game_start）
  - 权威描述：游戏开始时，你获得两张【瞒天过海】。当你受到伤害后，你可以选择一项：1.摸两张牌；2.从牌堆或者弃牌堆中获得一张你指定牌名的【过河拆桥】/【无懈可击】/【无中生有】。
  - 引用：实现 2 处（`src/engine/game-actions/dongzhao-skills.ts`×2）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-dongzhao.ts`×2）；登记：否
- 文本一致性：一致

### 迎驾（dongzhao_yingjia）

- 董昭（dongzhao） · `dongzhao_yingjia`（限定技（limited）；回合结束时（on_turn_end））
  - 权威描述：限定技，一名角色的回合结束后，若你本回合使用了大于等于两张同名锦囊牌，你可以弃置一张手牌，令一名角色执行一个额外的回合。此额外回合开始时，其摸两张牌。
  - 引用：实现 3 处（`src/engine/game-actions/dongzhao-skills.ts`×3）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-ai-legality.ts`×1、`checks/engine/_checks-dongzhao.ts`×1、`checks/engine/_checks-spec-optional-2.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（董昭）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 妙略**（董昭）：触发时机 on_game_start：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 迎驾**（董昭）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 迎驾**（董昭）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 迎驾**（董昭）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **代价 · 迎驾**（董昭）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 董昭（dongzhao）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：妙略（`dongzhao_miaolue`）、迎驾（`dongzhao_yingjia`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dongzhao
```
