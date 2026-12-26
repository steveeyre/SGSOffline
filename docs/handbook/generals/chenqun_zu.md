---
schema: 3
id: chenqun_zu
name: 族陈群
status: auto-draft
sourceHash: 6e5fda49e6271700b37068ab66ba05048e3d9ee241082cdc210c983fc7cd9db7
---

# 族陈群（chenqun_zu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：族陈群（chenqun_zu）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：13（变体（族））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：9 条操作逻辑
- 本文件源哈希：`6e5fda49e627`
- 同族其他技能组（技能组不同，不合并）：[界陈群（chenqun）](../generals/chenqun.md)、[SP陈群（chenqun_sp）](../generals/chenqun_sp.md)、[势陈群（chenqun_shi）](../generals/chenqun_shi.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/chenqun_zu.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族陈群（chenqun_zu） | 3 / male / wei | `brawl` | 辅助 / 条件补牌 | 革制、明典、士则 | auto-draft |

## 技能组与差异

### 革制（chenqun_zu_gezhi）

- 族陈群（chenqun_zu） · `chenqun_zu_gezhi`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：每回合限一次，当你或你攻击范围内的角色受到伤害后，若伤害来源不为你，你可以弃置你与伤害来源各一张牌，且可分配这些牌。若以此法弃置的两张牌类别不同，你与伤害来源本回合只能使用这些类别的牌。
  - 引用：实现 5 处（`src/engine/game-actions/damage-triggers.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/support.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-16.ts`×2、`checks/engine/_checks-skills-3.ts`×1、`checks/engine/_legal-check.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 明典（chenqun_zu_mingdian）

- 族陈群（chenqun_zu） · `chenqun_zu_mingdian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段或当你受到伤害后，你可以重铸若干张基本牌（每轮每个牌名限一次）。若你重铸了你本回合使用过的牌名，你获得一张手牌中未拥有牌名的基本牌。
  - 引用：实现 7 处（`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/activation-preselect.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-3.ts`×2、`checks/engine/_legal-check.ts`×2）；登记：是
- 文本一致性：一致

### 士则（chen_zu_shize）

- 族陈群（chenqun_zu） · `chen_zu_shize`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你于回合内使用牌首次被响应后，你令一名同族角色攻击范围+1，直到其下次受到伤害。
  - 引用：实现 3 处（`src/engine/game-actions/skill-core.ts`×2、`src/engine/game-actions/responses/support.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-3.ts`×1）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 革制每回合限一次：你或攻击范围内角色受到其他角色伤害后，可弃置你与伤害来源各一张牌并可分配；弃置的两张类别不同时，你与伤害来源本回合只能使用这些类别的牌。
- 革制的弃牌对象是伤害来源和自己，不是受伤对象；自己造成的伤害不触发，受伤对象也须在你攻击范围内。
- 封牌会把自己也封住：弃装备+锦囊后，本回合自己或队友濒死时也用不了对应类别；救人、自保优先时不要乱封类别。
- 分配革制牌时点确认：若分配时点取消，牌直接弃入弃牌堆，不会默认留给自己（与郭嘉遗计不同）。
- 明典：出牌阶段或受伤后可重铸若干基本牌，每轮每个牌名限一次；重铸了本回合使用过的牌名，可获得一张手牌中未拥有牌名的基本牌。
- 明典找牌思路：吃过桃、用过杀后再重铸同名牌，更容易摸到未拥有的基本牌；断杀时手里多桃酒闪，先吃桃再重铸桃，就大概率摸到杀。
- 受伤后革制与明典同时机触发，可自选先后：先明典找牌再用新牌去革制，或先革制拿敌人基本牌一起明典。
- 士则是锁定技：你回合内使用牌首次被响应后，令一名同族角色攻击范围+1，直到其下次受到伤害；每回合只加一次，自己一直不受伤则加成持续在场。
- 士则扩大攻击范围后革制可及的目标更多；同族队友在阵位上时优先给其加范围，配合武安国、界华雄等决斗/卖血同族收益更稳。

来源：[消除武将信息差之族陈群：革制、明典、士则机制盘点（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?action=printable&mobile=no&mod=viewthread&tid=2311265)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族陈群）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 革制**（族陈群）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 革制**（族陈群）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 革制**（族陈群）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 革制**（族陈群）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 明典**（族陈群）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 明典**（族陈群）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 士则**（族陈群）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 士则**（族陈群）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 士则**（族陈群）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **复用 · 士则**（族陈群）：与 族陈泰 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 族陈群（chenqun_zu）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 技能：革制（`chenqun_zu_gezhi`）、明典（`chenqun_zu_mingdian`）、士则（`chen_zu_shize`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chenqun_zu
```
