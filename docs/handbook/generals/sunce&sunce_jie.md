---
schema: 3
id: sunce
name: 孙策 / 界孙策
status: auto-draft
sourceHash: d3e9c83d59061523eba4c6505091874c83235eed308269599b1932b48c28a0a1
---

# 孙策 / 界孙策（sunce）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：孙策（sunce）、界孙策（sunce_jie）
- 定位：防御 / 肉盾
- 合并形态数：2
- 审校优先级：17（主公技模式差异；变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`d3e9c83d5906`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/sunce.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孙策（sunce） | 4 / male / wu | `classic2013` | 防御 / 肉盾 | 激昂、魂姿、立军 | auto-draft |
| 界孙策（sunce_jie） | 4 / male / wu | `balance`、`balance_ext`、`brawl` | 防御 / 肉盾 | 激昂、魂姿、立军 | auto-draft |

## 技能组与差异

### 激昂（sunce_jiang）

- 孙策（sunce） · `sunce_jiang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【决斗】或红色【杀】指定目标后，或成为【决斗】或红色【杀】的目标后，你可摸一张牌。
  - 引用：实现 8 处（`src/engine/game-actions/skill-core.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/respond-skill-activate.ts`×1 等 5 个文件）；AI 4 处（`src/engine/ai-damage.ts`×1、`src/engine/ai-keep.ts`×1、`src/engine/ai-synergy.ts`×1 等 4 个文件）；检查 2 处（`checks/engine/_checks-skills-1b.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界孙策（sunce_jie） · `sunce_jie_jiang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：①当你使用【决斗】或红色【杀】指定目标后，或成为【决斗】或红色【杀】的目标后，你可以摸一张牌；②当每回合首次有【决斗】和红色【杀】因弃置进入弃牌堆后，你可以失去1点体力并获得之。
  - 引用：实现 17 处（`src/engine/game-actions/skill-core.ts`×6、`src/engine/ai-respond/skill-activate-confirm.ts`×4、`src/engine/game-actions/respond-skill-activate.ts`×2 等 6 个文件）；AI 8 处（`src/engine/ai-damage.ts`×2、`src/engine/ai-keep.ts`×2、`src/engine/ai-synergy.ts`×2 等 4 个文件）；检查 5 处（`checks/engine/_checks-skills-1.ts`×2、`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-skills-1b.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

### 魂姿（sunce_hunzi）

- 孙策（sunce） · `sunce_hunzi`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若你的体力值为1，你减1点体力上限，然后获得技能"英姿"和"英魂"。
  - 引用：实现 2 处（`src/engine/general-playbook.ts`×1、`src/engine/turn-start-phase.ts`×1）；AI 3 处（`src/engine/ai-damage.ts`×1、`src/engine/ai-taunt.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-taunt-profile.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界孙策（sunce_jie） · `sunce_jie_hunzi`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，若你的体力值为1，你加1点体力上限，获得“英姿”和“英魂”，然后你选择一项：1.摸两张牌；2.回复1点体力。
  - 引用：实现 7 处（`src/engine/turn-start-phase.ts`×3、`src/engine/general-playbook.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 6 处（`src/engine/ai-damage.ts`×2、`src/engine/ai-taunt.ts`×2、`src/engine/local-ai.ts`×2）；检查 12 处（`checks/engine/_checks-skills-1.ts`×7、`checks/engine/_skill-confirm-policy.ts`×2、`checks/engine/_variant-text-data.ts`×2 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 立军（sunce_lijun）

- 界孙策（sunce_jie） · `sunce_jie_lijun`（被动技（passive）；使用牌时（on_use_card）；主公技）
  - 权威描述：主公技，其他吴势力角色的出牌阶段限一次，当其使用【杀】结算结束后，其可以将此【杀】交给你并摸一张牌
  - 引用：实现 6 处（`src/engine/game-actions/lord-more-skills.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 6 处（`checks/engine/_checks-brawl-state.ts`×4、`checks/engine/_skill-confirm-policy.ts`×2）；登记：否
- 孙策（sunce） · `sunce_lijun`（被动技（passive）；使用牌时（on_use_card）；主公技）
  - 权威描述：主公技，其他吴势力角色的出牌阶段限一次，当其使用【杀】结算结束后，其可以将此【杀】交给你并摸一张牌
  - 引用：实现 5 处（`src/engine/game-actions/lord-more-skills.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-state.ts`×3、`checks/engine/_skill-confirm-policy.ts`×2）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 激昂：使用/成为决斗或红色杀目标后可摸1；自己优先使用红杀/决斗触发过牌，回合外被红杀/决斗也能摸；界孙策每回合首次决斗/红杀因弃置进弃牌堆后可失1体力获得之，关键牌可回收，但别为普通牌卖血。
- 魂姿觉醒：准备阶段体力值为1（界孙策根据版本体力≤2/1）时减上限、获得英姿+英魂（界孙策还能摸2或回1）；提前规划卖血/留桃，别在敌方集火时硬卖到1血被秒；觉醒后英姿拉牌差、英魂拆敌方核心或给队友补牌。
- 英魂：已受伤时准备阶段选一名其他角色，令其摸X弃1或摸1弃X（X=已损失体力）；优先对敌方核心用弃牌分支拆桃/闪/装备，或对缺牌队友用摸牌分支。
- 立军：主公技，其他吴势力角色出牌阶段限一次，使用杀结算后可把杀交给你并摸1；优先让多刀/连弩吴将传杀给你续连弩；无主公位模式不生效。
- 配合与留牌：貂蝉离间、关羽/刘备给红杀决斗可刷激昂；怕拆迁和压血线，留桃/闪，红杀/决斗是核心资源。
- 形态差异：标孙策觉醒更难（1血），界孙策觉醒更易且觉醒后手牌上限更高；非主公位体力上限减少更伤，尽量在主公位选。
- 激昂触发频率一般，不要只靠摸牌，留红杀/决斗主动触发。
- 做主公孙策时，吴势力队友制霸拼点可送牌，但反贼也可能用大点拼走牌；觉醒后可拒绝。

来源：[界孙策前瞻攻略（三国杀移动版官网）](https://www.sanguosha.cn/news-info.html?from=guide&id=136)、[界孙策技能介绍（三国杀移动版官网）](https://www.sanguosha.cn/index.php/hero-detail-295.html)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孙策、界孙策）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 激昂**（孙策、界孙策）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 激昂**（孙策、界孙策）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 魂姿**（孙策、界孙策）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 立军**（孙策、界孙策）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 立军**（孙策、界孙策）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **模式 · 立军**（孙策、界孙策）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。
- **次数 · 激昂**（界孙策）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 激昂**（界孙策）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 激昂**（界孙策）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **回复 · 魂姿**（界孙策）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 孙策（sunce）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wu
- 将池：`classic2013`
- 变体关系：无
- 技能：激昂（`sunce_jiang`）、魂姿（`sunce_hunzi`）、立军（`sunce_lijun`）

### 界孙策（sunce_jie）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wu
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：界（基武将：孙策（sunce））
- 技能：激昂（`sunce_jie_jiang`）、魂姿（`sunce_jie_hunzi`）、立军（`sunce_jie_lijun`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunce
```
