---
schema: 3
id: diaochan_sp
name: SP貂蝉
status: auto-draft
sourceHash: edd1492edc8e18a9db8ded8b46d12d6ee017401982e40c19ec6349dec7cd9948
---

# SP貂蝉（diaochan_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP貂蝉（diaochan_sp）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：7（变体（SP））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`edd1492edc8e`
- 同族其他技能组（技能组不同，不合并）：[貂蝉 / 界貂蝉（diaochan）](../generals/diaochan&diaochan_jie.md)、[神貂蝉（diaochan_shen）](../generals/diaochan_shen.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：SP貂蝉 的子流派是「特殊辅助」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **卖血安全线 · 死志**：「死志」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 死志**：「死志」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP貂蝉（diaochan_sp） | 3 / female / qun | `brawl` | 辅助 / 特殊辅助 | 秘会、死志 | auto-draft |

## 技能组与差异

### 秘会（diaochan_sp_mihui）

- SP貂蝉（diaochan_sp） · `diaochan_sp_mihui`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每轮结束时，你可以选择一名男性角色，你先执行一个含三个你选择的阶段的额外回合，然后其执行一个含剩余三个阶段的额外回合。
  - 引用：实现 7 处（`src/engine/game-actions/jiaxu-sp-skills.ts`×7）；AI 3 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-10.ts`×3、`checks/engine/_checks-spec-optional-22.ts`×2）；登记：是
- 文本一致性：一致

### 死志（diaochan_sp_sizhi）

- SP貂蝉（diaochan_sp） · `diaochan_sp_sizhi`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段或当你受到伤害后，你可摸两张牌并拼点：除非赢的拼点牌为红色，否则须重复此流程；然后此回合结束阶段，你失去没赢次数点体力。
  - 引用：实现 7 处（`src/engine/game-actions/diaochan-sp-sizhi.ts`×3、`src/engine/game-actions/jiaxu-sp-skills.ts`×2、`src/engine/activation-preselect.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-skills-10.ts`×6、`checks/engine/_checks-core.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP貂蝉）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 秘会**（SP貂蝉）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 死志**（SP貂蝉）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **留牌 · 死志**（SP貂蝉）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### SP貂蝉（diaochan_sp）

- 定位：辅助 / 特殊辅助
- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：SP（基武将：貂蝉（diaochan））
- 技能：秘会（`diaochan_sp_mihui`）、死志（`diaochan_sp_sizhi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=diaochan_sp
```
