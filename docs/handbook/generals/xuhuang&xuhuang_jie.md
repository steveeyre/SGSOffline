---
schema: 3
id: xuhuang
name: 徐晃 / 界徐晃
status: auto-draft
sourceHash: 1a29359df66459c6e8d262c62c69bf597e7b23935819badfc5ccc7f0596c2cb8
---

# 徐晃 / 界徐晃（xuhuang）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：徐晃（xuhuang）、界徐晃（xuhuang_jie）
- 定位：控制 / 限制摸牌
- 合并形态数：2
- 审校优先级：10（变体（界）；无检查引用：截輜）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`1a29359df664`
- 同族其他技能组（技能组不同，不合并）：[SP徐晃（xuhuang_sp）](../generals/xuhuang_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xuhuang.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 徐晃（xuhuang） | 4 / male / wei | `classic2013`、`balance`、`balance_ext` | 控制 / 限制摸牌 | 断粮 | auto-draft |
| 界徐晃（xuhuang_jie） | 4 / male / wei | `brawl` | 控制 / 限制摸牌 | 断粮、截輜 | auto-draft |

## 技能组与差异

### 断粮（xuhuang_duanliang）

- 徐晃（xuhuang） · `xuhuang_duanliang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：①你可以将一张黑色非锦囊牌当【兵粮寸断】使用；②你对距离为2的其他角色使用【兵粮寸断】无距离限制。
  - 引用：实现 4 处（`src/engine/game-actions/skill-use.ts`×2、`src/engine/general-playbook.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 3 处（`src/engine/local-ai-play.ts`×2、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-1.ts`×1、`checks/engine/_checks-skills-2.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界徐晃（xuhuang_jie） · `xuhuang_jie_duanliang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：①你可以将一张黑色非锦囊牌当【兵粮寸断】使用；②你对手牌数不小于你的其他角色使用【兵粮寸断】无距离限制。
  - 引用：实现 8 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/general-playbook.ts`×2、`src/engine/hand-tendency.ts`×2）；AI 7 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×3）；检查 7 处（`checks/engine/_checks-skills-1.ts`×3、`checks/engine/_checks-skills-2.ts`×2、`checks/engine/_variant-text-data.ts`×2）；登记：否
- 文本一致性：存在 2 种不同描述

### 截輜（xuhuang_jiezi）

- 界徐晃（xuhuang_jie） · `xuhuang_jiezi`（锁定技（locked）；摸牌阶段（on_draw_cards））
  - 权威描述：锁定技，当一名其他角色跳过摸牌阶段后，你摸一张牌。
  - 引用：实现 1 处（`src/engine/turn-phase-flow.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 形态差异：断粮两形态都可把黑色非锦囊牌当【兵粮寸断】使用；标徐晃对距离为2的其他角色使用兵粮无距离限制，界徐晃对手牌数不小于自己的其他角色使用兵粮无距离限制；【截輜】（其他角色跳过摸牌阶段后你摸1）为界徐晃独有，标徐晃没有。
- 断粮：黑色基本牌或装备牌可当兵粮，优先兵敌方核心/依赖过牌者；同一角色判定区已有兵粮时不能重复兵；黑杀、黑装备是转化材料，别为了兵粮把输出/防御打空；兵粮收益有延迟，先算收益再决定兵谁。
- 界徐晃断粮距离：对手牌数不小于你的角色使用兵粮无距离限制，可兵远位高牌量/核心；先比较双方手牌数，若目标手牌少于你可能仍受距离限制；标徐晃只能无距离兵距离为2的角色，按当前形态选目标。
- 截輜：锁定技，一名其他角色跳过摸牌阶段后你摸一张牌（兵粮判定成功或其他角色技能跳摸牌都算）；摸到的牌直接归自己，不需要分配；尽量让更多敌人中兵粮，或配合界许褚、张郃、夏侯渊等会跳过摸牌阶段的队友滚动摸牌。
- 定位节奏：4血控制，不要只兵粮不输出；先兵核心再集火，牌差拉开后转输出；回合外红牌多为闪/桃，注意留防御；界徐晃靠截輜补牌可更积极地使用兵粮，标徐晃用兵粮更需算牌。

来源：[三国杀徐晃/界徐晃玩法攻略（三国杀移动版 / 小米游戏中心 / 官方社区）](https://www.sanguosha.cn/pc/hero-detail-275.html)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（徐晃、界徐晃）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 断粮**（徐晃、界徐晃）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **目标 · 断粮**（徐晃、界徐晃）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 断粮**（徐晃、界徐晃）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 截輜**（界徐晃）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 徐晃（xuhuang）

- 定位：控制 / 限制摸牌
- 体力/性别/势力：4 / male / wei
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：断粮（`xuhuang_duanliang`）

### 界徐晃（xuhuang_jie）

- 定位：控制 / 限制摸牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：界（基武将：徐晃（xuhuang））
- 技能：断粮（`xuhuang_jie_duanliang`）、截輜（`xuhuang_jiezi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuhuang
```
