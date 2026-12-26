---
schema: 3
id: xuchu_jie
name: 界许褚
status: auto-draft
sourceHash: 6399ec72fddd51c18c15d80dff01bbc33a5b529e201a941a36ec4b902a74fdb8
---

# 界许褚（xuchu_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界许褚（xuchu_jie）
- 定位：菜刀 / 加伤
- 合并形态数：1
- 审校优先级：5（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 本文件源哈希：`6399ec72fddd`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xuchu_jie.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界许褚（xuchu_jie） | 4 / male / wei | `balance`、`balance_ext`、`brawl` | 菜刀 / 加伤 | 裸衣 | auto-draft |

## 技能组与差异

### 裸衣（xuchu_luoyi）

- 界许褚（xuchu_jie） · `xuchu_jie_luoyi`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段开始时，你可以亮出牌堆顶的X张牌（X为你的空白装备栏数），你可以获得其中的基本牌、武器牌和【决斗】并放弃摸牌；若如此做，直到你的下回合开始，你为伤害来源的【杀】或【决斗】造成的伤害+1。
  - 引用：实现 17 处（`src/engine/general-meta.ts`×10、`src/engine/turn-phase-flow.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 7 个文件）；AI 5 处（`src/engine/local-ai.ts`×2、`src/engine/ai-forecast.ts`×1、`src/engine/ai-memory.ts`×1 等 4 个文件）；检查 8 处（`checks/modes/_checks-oddity.ts`×3、`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_checks-spec-optional-20.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界许褚）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 裸衣**（界许褚）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。

## 形态详情

### 界许褚（xuchu_jie）

- 定位：菜刀 / 加伤
- 体力/性别/势力：4 / male / wei
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：裸衣（`xuchu_jie_luoyi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuchu_jie
```
