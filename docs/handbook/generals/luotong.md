---
schema: 3
id: luotong
name: 骆统
status: auto-draft
sourceHash: 5d3ba645f2c1ca7aa833e52f00b9878868c563a07e8b9b3a7da130be2fa6b483
---

# 骆统（luotong）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：骆统（luotong）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：10（无检查引用：仁政；无检查引用：进谏）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`5d3ba645f2c1`
- 同族其他技能组（技能组不同，不合并）：[谋骆统（luotong_mou）](../generals/luotong_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 仁政**：「仁政」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **卖血安全线 · 进谏**：「进谏」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 骆统（luotong） | 3 / male / wu | `brawl` | 防御 / 肉盾 | 仁政、进谏 | auto-draft |

## 技能组与差异

### 仁政（luotong_renzheng）

- 骆统（luotong） · `luotong_renzheng`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，当一次伤害结算结束后，若此次伤害被减少或防止过，你摸两张牌。
  - 引用：实现 3 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×1、`src/engine/game-actions/luotong-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 进谏（luotong_jinjian）

- 骆统（luotong） · `luotong_jinjian`（被动技（passive）；on_damage_dealt）
  - 权威描述：当你造成/受到伤害时，你可以令此伤害+1/-1，然后你本回合下一次造成/受到伤害时，你不能发动此技能且此伤害-1/+1。
  - 引用：实现 6 处（`src/engine/game-actions/luotong-skills.ts`×5、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（骆统）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **机制 · 仁政**（骆统）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **边界 · 仁政**（骆统）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 进谏**（骆统）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 骆统（luotong）

- 定位：防御 / 肉盾
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：仁政（`luotong_renzheng`）、进谏（`luotong_jinjian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luotong
```
