---
schema: 3
id: menghuo_sp
name: SP孟获
status: auto-draft
sourceHash: 5b54a9940b97e4a084a8d97a09c69a69b444bd657798a55f920d391410732a02
---

# SP孟获（menghuo_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP孟获（menghuo_sp）
- 定位：直伤 / 群体锦囊
- 合并形态数：1
- 审校优先级：5（变体（SP））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`5b54a9940b97`
- 同族其他技能组（技能组不同，不合并）：[孟获（menghuo）](../generals/menghuo.md)、[谋孟获（menghuo_mou）](../generals/menghuo_mou.md)、[界孟获（menghuo_jie）](../generals/menghuo_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 蛮王**：「蛮王」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 蛮王**：「蛮王」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP孟获（menghuo_sp） | 4 / male / qun | `brawl` | 直伤 / 群体锦囊 | 蛮王 | auto-draft |

## 技能组与差异

### 蛮王（menghuo_sp_manwang）

- SP孟获（menghuo_sp） · `menghuo_sp_manwang`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以弃置任意张牌并依次执行等量项：1.获得技能“叛侵”；2.摸一张牌；3.回复1点体力；4.摸两张牌并失去技能“叛侵”。
  - 引用：实现 3 处（`src/engine/game-actions/skill-use.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-engine-rules.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP孟获）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 蛮王**（SP孟获）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 蛮王**（SP孟获）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **回复 · 蛮王**（SP孟获）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP孟获（menghuo_sp）

- 定位：直伤 / 群体锦囊
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：SP（基武将：孟获（menghuo））
- 技能：蛮王（`menghuo_sp_manwang`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=menghuo_sp
```
