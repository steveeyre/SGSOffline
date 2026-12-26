---
schema: 3
id: zhangxuan
name: 张璇
status: auto-draft
sourceHash: 1e47cf03360358ec9f005d05f4de56b022c4c9ae5fc481849022154c1f64777a
---

# 张璇（zhangxuan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：张璇（zhangxuan）
- 定位：控制 / 特殊控制
- 合并形态数：1
- 审校优先级：8
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`1e47cf033603`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：张璇 的子流派是「特殊控制」，通用模板覆盖不足：请说明核心循环与关键操作顺序。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张璇（zhangxuan） | 3 / female / wu | `brawl` | 控制 / 特殊控制 | 同礼、奢葬 | auto-draft |

## 技能组与差异

### 同礼（zhangxuan_tongli）

- 张璇（zhangxuan） · `zhangxuan_tongli`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：出牌阶段，当你使用牌指定目标后，若你本阶段使用过X张牌（X为你手牌中的花色数），你可以令此牌效果额外执行X次。
  - 引用：实现 2 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×2）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

### 奢葬（zhangxuan_shezang）

- 张璇（zhangxuan） · `zhangxuan_shezang`（被动技（passive）；濒死时（on_dying））
  - 权威描述：每轮限一次，当你进入濒死状态时，或当其他角色于你的回合内进入濒死状态时，你可以从牌堆底开始依次获得每种花色的牌各一张。
  - 引用：实现 1 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张璇）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 同礼**（张璇）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 同礼**（张璇）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 奢葬**（张璇）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 奢葬**（张璇）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 奢葬**（张璇）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 张璇（zhangxuan）

- 定位：控制 / 特殊控制
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：无
- 技能：同礼（`zhangxuan_tongli`）、奢葬（`zhangxuan_shezang`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangxuan
```
