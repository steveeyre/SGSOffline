---
schema: 3
id: luoxian_sp
name: SP罗宪
status: auto-draft
sourceHash: cd63859dfefd0d252f53983870feeb432195e9d52c4d6d221c41282d86d3d762
---

# SP罗宪（luoxian_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP罗宪（luoxian_sp）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：5（变体（SP））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`cd63859dfefd`
- 同族其他技能组（技能组不同，不合并）：[罗宪（luoxian）](../generals/luoxian.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 果毅**：「果毅」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP罗宪（luoxian_sp） | 4 / male / shu | `brawl` | 牌差 / 多摸牌 | 果毅 | auto-draft |

## 技能组与差异

### 果毅（luoxian_sp_guoyi）

- SP罗宪（luoxian_sp） · `luoxian_sp_guoyi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：你失去过的牌的回合结束时，你可以根据失去牌类型数依次执行到某一项：1、卜算3；2、摸两张牌；3、造成1点伤害。
  - 引用：实现 1 处（`src/engine/game-actions/luoxian-sp-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-14.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP罗宪）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 果毅**（SP罗宪）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### SP罗宪（luoxian_sp）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：SP（基武将：罗宪（luoxian））
- 技能：果毅（`luoxian_sp_guoyi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luoxian_sp
```
