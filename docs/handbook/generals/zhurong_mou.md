---
schema: 3
id: zhurong_mou
name: 谋祝融
status: auto-draft
sourceHash: 2eb396303a501de3fbef7dc0d701043859a922b900814c2b4ca860f04cbc75ff
---

# 谋祝融（zhurong_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋祝融（zhurong_mou）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：12（变体（谋）；无检查引用：牙镰）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`2eb396303a50`
- 同族其他技能组（技能组不同，不合并）：[SP祝融（zhurong_sp）](../generals/zhurong_sp.md)、[界祝融（zhurong_jie）](../generals/zhurong_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 刃掣**：「刃掣」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 刃掣**：「刃掣」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **转化优先级 · 牙镰**：「牙镰」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋祝融（zhurong_mou） | 4 / female / qun | `brawl` | 直伤 / 技能直伤 | 刃掣、牙镰 | auto-draft |

## 技能组与差异

### 刃掣（zhurong_mou_renche）

- 谋祝融（zhurong_mou） · `zhurong_mou_renche`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限X次，你可弃置X张牌并令至多X名其他角色各弃置一张牌（X为本回合弃牌堆中【杀】的数量且至少为1）。每有角色因此弃置牌不为【杀】，你便摸一张牌。
  - 引用：实现 3 处（`src/engine/game-actions/wangyun-zu-skills.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-zero-assert.ts`×5、`checks/engine/_checks-skills-4b.ts`×1）；登记：是
- 文本一致性：一致

### 牙镰（zhurong_mou_yalian）

- 谋祝融（zhurong_mou） · `zhurong_mou_yalian`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每阶段结束时，若你此阶段失去过【杀】（不因使用），你可以视为对任意名手牌数小于等于X的角色使用一张火【杀】（X为本回合弃牌堆中【杀】的数量且至少为1）。
  - 引用：实现 2 处（`src/engine/game-actions/wangyun-zu-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋祝融）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 刃掣**（谋祝融）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 刃掣**（谋祝融）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 牙镰**（谋祝融）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 牙镰**（谋祝融）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 牙镰**（谋祝融）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋祝融（zhurong_mou）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / female / qun
- 将池：`brawl`
- 变体关系：谋（未找到同名基武将，按独立卡处理）
- 技能：刃掣（`zhurong_mou_renche`）、牙镰（`zhurong_mou_yalian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhurong_mou
```
