---
schema: 3
id: wangrong
name: 王荣
status: auto-draft
sourceHash: 65df498d041d264321b7939ac9b655e3065c7719abd9106d2f5fe100462f0426
---

# 王荣（wangrong）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：王荣（wangrong）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：12（长文本技能：吉占）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`65df498d041d`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 吉占**：「吉占」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 丰姿**：「丰姿」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 王荣（wangrong） | 3 / female / qun | `brawl` | 牌差 / 多摸牌 | 吉占、丰姿、赋颂 | auto-draft |

## 技能组与差异

### 吉占（wangrong_jizhan）

- 王荣（wangrong） · `wangrong_jizhan`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段，你可以改为展示牌堆顶的一张牌，若点数和不大于 21，你可以重复此流程。你获得你以此法展示的所有牌。摸牌阶段结束时，若此阶段你获得的牌点数和：等于 21，你可以对一名其他角色造成 1 点伤害；大于 21，你失去 1 点体力
  - 引用：实现 5 处（`src/engine/game-actions/wangrong-skills.ts`×5）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-1221.ts`×2）；登记：否
- 文本一致性：一致

### 丰姿（wangrong_fengzi）

- 王荣（wangrong） · `wangrong_fengzi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：出牌阶段限一次，当你使用基本牌或普通锦囊牌时，你可弃置一张同类型的手牌，令此牌额外结算一次。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/wangrong-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-1221.ts`×2）；登记：否
- 文本一致性：一致

### 赋颂（wangrong_fusong）

- 王荣（wangrong） · `wangrong_fusong`（被动技（passive）；濒死时（on_dying））
  - 权威描述：当你死亡时，你可以令一名体力上限大于你的角色选择一项：1.获得技能“丰姿”；2.获得技能“吉占”。
  - 引用：实现 6 处（`src/engine/game-actions/wangrong-skills.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-1221.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（王荣）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 吉占**（王荣）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **留牌 · 吉占**（王荣）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 丰姿**（王荣）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 丰姿**（王荣）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 丰姿**（王荣）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 赋颂**（王荣）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 王荣（wangrong）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：无
- 技能：吉占（`wangrong_jizhan`）、丰姿（`wangrong_fengzi`）、赋颂（`wangrong_fusong`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangrong
```
