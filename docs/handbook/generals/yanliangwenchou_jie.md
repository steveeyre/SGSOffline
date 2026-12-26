---
schema: 3
id: yanliangwenchou_jie
name: 界颜良文丑
status: auto-draft
sourceHash: 02f09440ee55057a2e39a06aad8cfcb45c27c448d3b849774733473dc42dac31
---

# 界颜良文丑（yanliangwenchou_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界颜良文丑（yanliangwenchou_jie）
- 定位：直伤 / 决斗
- 合并形态数：1
- 审校优先级：5（变体（界））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`02f09440ee55`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 双雄**：「双雄」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界颜良文丑（yanliangwenchou_jie） | 4 / male / qun | `brawl` | 直伤 / 决斗 | 双雄 | auto-draft |

## 技能组与差异

### 双雄（yanliang_shuangxiong）

- 界颜良文丑（yanliangwenchou_jie） · `yanliang_shuangxiong`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：①摸牌阶段结束时，你可以弃置一张牌，若如此做，本回合你可以将任意一张与以此法弃置的牌颜色不同的牌当【决斗】使用；②结束阶段，你获得本回合对你造成伤害的牌。
  - 引用：实现 11 处（`src/engine/turn-phase-flow.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/card-play-tail.ts`×1 等 10 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-19.ts`×2、`checks/engine/_checks-zero-assert.ts`×1、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界颜良文丑）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 双雄**（界颜良文丑）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **代价 · 双雄**（界颜良文丑）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界颜良文丑（yanliangwenchou_jie）

- 定位：直伤 / 决斗
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：双雄（`yanliang_shuangxiong`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yanliangwenchou_jie
```
