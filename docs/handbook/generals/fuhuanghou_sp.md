---
schema: 3
id: fuhuanghou_sp
name: SP伏皇后
status: auto-draft
sourceHash: c0b619138f0af01593a4ad5e24db79936ac8b5b30d2df2afb1029e30ec95f47f
---

# SP伏皇后（fuhuanghou_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP伏皇后（fuhuanghou_sp）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：11（变体（SP））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`c0b619138f0a`
- 同族其他技能组（技能组不同，不合并）：[界伏皇后（fuhuanghou_jie）](../generals/fuhuanghou_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 密图**：「密图」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **补牌分配 · 密图**：「密图」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **判定与控顶 · 潜流**：「潜流」的判定/控顶策略：什么时候改判或控顶，哪些判定值得交牌？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP伏皇后（fuhuanghou_sp） | 3 / female / qun | `brawl` | 控制 / 影响手牌 | 密图、潜流 | auto-draft |

## 技能组与差异

### 密图（fuhuanghou_sp_mitu）

- SP伏皇后（fuhuanghou_sp） · `fuhuanghou_sp_mitu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以令至多三名角色各摸一张牌并展示之，这些角色可以与你指定的另一名角色拼点，赢的角色视为对没赢的角色使用一张【杀】，然后你减X点体力上限（X为其中未用展示牌拼点的角色数）。
  - 引用：实现 7 处（`src/engine/game-actions/respond-target-pick.ts`×2、`src/engine/turn-start-phase.ts`×2、`src/engine/game-actions/pindian.ts`×1 等 5 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-8.ts`×5）；登记：否
- 文本一致性：一致

### 潜流（fuhuanghou_sp_qianliu）

- SP伏皇后（fuhuanghou_sp） · `fuhuanghou_sp_qianliu`（被动技（passive）；on_used_as_target）
  - 权威描述：当与你距离1以内的角色成为【杀】的目标后，你可以观看牌堆底的四张牌并以任意顺序置于牌堆顶或牌堆底，若这些牌花色各不同，你可以展示并获得之。
  - 引用：实现 5 处（`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-common.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-8.ts`×4）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP伏皇后）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 密图**（SP伏皇后）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 密图**（SP伏皇后）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 潜流**（SP伏皇后）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **目标 · 潜流**（SP伏皇后）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 潜流**（SP伏皇后）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### SP伏皇后（fuhuanghou_sp）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：密图（`fuhuanghou_sp_mitu`）、潜流（`fuhuanghou_sp_qianliu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=fuhuanghou_sp
```
