---
schema: 3
id: huangyueying_mou
name: 谋黄月英
status: auto-draft
sourceHash: 4c28cfb26635f86686889cf88f2c8ef8c4b7ea886b67438bbc0d740d93af8753
---

# 谋黄月英（huangyueying_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋黄月英（huangyueying_mou）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：11（变体（谋）；长文本技能：并才）
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`4c28cfb26635`
- 同族其他技能组（技能组不同，不合并）：[黄月英 / 界黄月英（huangyueying）](../generals/huangyueying&huangyueying_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 理贤**：「理贤」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋黄月英（huangyueying_mou） | 3 / female / shu | `brawl` | 牌差 / 多摸牌 | 理贤、并才 | auto-draft |

## 技能组与差异

### 理贤（huangyueying_mou_lixian）

- 谋黄月英（huangyueying_mou） · `huangyueying_mou_lixian`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：①当你受到伤害后，你可将一张牌当【无中生有】使用；②当你以此法使用过三种不同牌名的锦囊牌后，你可以于结束阶段发动此技能。
  - 引用：实现 2 处（`src/engine/game-actions/huangyueying-mou-skills.ts`×1、`src/engine/game-actions/lixian-prep.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-mou-mashu-huangyueying-20261226.ts`×5）；登记：否
- 文本一致性：一致

### 并才（huangyueying_mou_bingcai）

- 谋黄月英（huangyueying_mou） · `huangyueying_mou_bingcai`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当每回合的第一张基本牌被使用时，你可以重铸一张牌。若这两张牌均为伤害牌或非伤害牌，你令第一张基本牌对目标角色再结算一次。若你以此法重铸了锦囊牌，你为“理贤”添加一种牌名：【顺手牵羊】；【过河拆桥】；【铁索连环】。若以上牌名均已添加，你可以于准备阶段发动“理贤”。
  - 引用：实现 1 处（`src/engine/game-actions/huangyueying-mou-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-mou-mashu-huangyueying-20261226.ts`×4）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋黄月英）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 理贤**（谋黄月英）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **时机 · 并才**（谋黄月英）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 并才**（谋黄月英）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **联动 · 并才**（谋黄月英）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋黄月英（huangyueying_mou）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / shu
- 将池：`brawl`
- 变体关系：谋（基武将：黄月英（huangyueying））
- 技能：理贤（`huangyueying_mou_lixian`）、并才（`huangyueying_mou_bingcai`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huangyueying_mou
```
