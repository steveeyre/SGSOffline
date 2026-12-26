---
schema: 3
id: weiyan_shi
name: 势魏延
status: auto-draft
sourceHash: 514fb764df1f7238c365da36e5d623a42bb922d36574021a5fb6db80cda27368
---

# 势魏延（weiyan_shi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：势魏延（weiyan_shi）
- 定位：菜刀 / 加伤
- 合并形态数：1
- 审校优先级：9（变体（势））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`514fb764df1f`
- 同族其他技能组（技能组不同，不合并）：[魏延（weiyan）](../generals/weiyan.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 壮誓**：「壮誓」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 壮誓**：「壮誓」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **代价取舍 · 饮战**：「饮战」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 势魏延（weiyan_shi） | 4 / male / shu | `brawl` | 菜刀 / 加伤 | 壮誓、饮战、孤厉 | auto-draft |

## 技能组与差异

### 壮誓（weiyan_shi_zhuangshi）

- 势魏延（weiyan_shi） · `weiyan_shi_zhuangshi`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以执行其中的任意项：1.弃置任意张手牌，然后你于此阶段内使用的前等量张牌无距离限制且不可被响应；2.失去任意点体力，然后你于此阶段内使用的前等量张牌不计入次数。
  - 引用：实现 1 处（`src/engine/game-actions/weiyan-shi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-weiyan-shi.ts`×3）；登记：否
- 文本一致性：一致

### 饮战（weiyan_shi_yinzhan）

- 势魏延（weiyan_shi） · `weiyan_shi_yinzhan`（锁定技（locked）；on_damage_dealt）
  - 权威描述：锁定技，当你使用【杀】对一名角色造成伤害时，若你的体力值小于等于其，则此伤害+1；牌数小于等于其，则你于此【杀】结算结束后弃置其一张牌。「乘势」：你回复1点体力并获得其以此法弃置的牌。
  - 引用：实现 2 处（`src/engine/game-actions/card-play.ts`×1、`src/engine/game-actions/weiyan-shi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-weiyan-shi.ts`×1）；登记：否
- 文本一致性：一致

### 孤厉（weiyan_shi_guli）

- 势魏延（weiyan_shi） · `weiyan_shi_guli`（锁定技（locked）；on_killed）
  - 权威描述：锁定技，你杀死一名角色/进入濒死状态后，你获得「狂骨」/「困奋」，然后失去「孤厉」/「孤厉」与「壮誓」。
  - 引用：实现 1 处（`src/engine/game-actions/weiyan-shi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-weiyan-shi.ts`×3）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（势魏延）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 壮誓**（势魏延）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 壮誓**（势魏延）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 壮誓**（势魏延）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **机制 · 饮战**（势魏延）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 饮战**（势魏延）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **回复 · 饮战**（势魏延）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **机制 · 孤厉**（势魏延）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 势魏延（weiyan_shi）

- 定位：菜刀 / 加伤
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：势（基武将：魏延（weiyan））
- 技能：壮誓（`weiyan_shi_zhuangshi`）、饮战（`weiyan_shi_yinzhan`）、孤厉（`weiyan_shi_guli`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=weiyan_shi
```
