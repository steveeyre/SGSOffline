---
schema: 3
id: guanping_jie
name: 界关平
status: auto-draft
sourceHash: 3b7d89ab7db139769389cbc8ce4f11a89e34244b4c74a8e74e640a57ef0d10a9
---

# 界关平（guanping_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界关平（guanping_jie）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：7（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`3b7d89ab7db1`
- 同族其他技能组（技能组不同，不合并）：[SP关平（guanping_sp）](../generals/guanping_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/guanping_jie.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界关平（guanping_jie） | 4 / male / shu | `brawl` | 辅助 / 特殊辅助 | 龙吟、竭勇 | auto-draft |

## 技能组与差异

### 龙吟（guanping_longyin）

- 界关平（guanping_jie） · `guanping_jie_longyin`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当一名角色于其出牌阶段内使用【杀】时，你可以弃置一张牌，令此【杀】不计入此阶段使用次数，若此【杀】为红色，你摸一张牌。
  - 引用：实现 8 处（`src/engine/general-meta.ts`×3、`src/engine/game-actions/card-play.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-guanping-jie.ts`×3、`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-spec-optional-11.ts`×2 等 5 个文件）；登记：否
- 文本一致性：一致

### 竭勇（guanping_jieyong）

- 界关平（guanping_jie） · `guanping_jie_jieyong`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可将手牌中最后一张红色牌当【杀】使用或打出。
  - 引用：实现 2 处（`src/engine/game-actions/card-play-tail.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 3 处（`src/engine/ai-respond-helpers.ts`×1、`src/engine/local-ai-play-candidates.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 核心循环：任意角色在其出牌阶段使用【杀】时，龙吟弃一张牌令此杀不计阶段次数；红杀你再摸一张，靠弃牌摸牌调整手牌结构，竭勇把最后一张红牌当杀，红杀又能触发龙吟。
- 龙吟仅对出牌阶段内使用的杀生效；南蛮入侵、决斗、响应他人杀的出杀不能触发龙吟。
- 代价取舍：龙吟稳定弃一张牌；黑杀无过牌尽量少开，亏牌；红杀才弃废牌换摸一张，同时保留竭勇要用的最后一张红牌，别提前弃掉。
- 补牌分配：龙吟摸到的牌优先配合有连弩/多杀的队友爆发，自己也留一张防御；残局敌方出红杀时，也可弃废牌换一张未知牌。
- 竭勇：手牌只剩最后一张红牌时可当杀使用或打出，可用于回合内补刀或响应救急。
- 界关平是特殊辅助，不再是单纯的连弩挂件：龙吟反复制衡手牌、竭勇自主转化杀，需要预判队友出杀节奏和自己的手牌颜色结构。
- 自己出杀、队友出杀、敌人出杀都能触发龙吟，注意回合外敌方红杀也是弃废牌换牌的机会。

来源：[OL界关平技能完整详解（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?action=printable&mobile=no&mod=viewthread&tid=2272846)、[界关平设计简评（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?authorid=1652184&mobile=no&mod=viewthread&tid=2108987)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界关平）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **留牌**（界关平）：依赖【杀】：留牌与摸牌计划要保证有杀可用；火杀/雷杀/冰杀/刺杀都按【杀】族口径计算。
- **时机 · 龙吟**（界关平）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 龙吟**（界关平）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 龙吟**（界关平）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 竭勇**（界关平）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 竭勇**（界关平）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界关平（guanping_jie）

- 定位：辅助 / 特殊辅助
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：需【杀】
- 技能：龙吟（`guanping_jie_longyin`）、竭勇（`guanping_jie_jieyong`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guanping_jie
```
