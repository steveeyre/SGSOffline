---
schema: 3
id: sunquan
name: 孙权 / 孙权-竞
status: auto-draft
sourceHash: a785a2ecb89bd85e1945b31c0829acda68326e2f98b6047f4a4dc7dcb6d45bcf
---

# 孙权 / 孙权-竞（sunquan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：孙权（sunquan）、孙权-竞（sunquan_jing）
- 定位：牌差 / 利用废牌
- 合并形态数：2
- 审校优先级：13（主公技模式差异；变体（竞））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`a785a2ecb89b`
- 同族其他技能组（技能组不同，不合并）：[神孙权（sunquan_shen）](../generals/sunquan_shen.md)、[SP孙权（sunquan_sp）](../generals/sunquan_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/sunquan.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孙权（sunquan） | 4 / male / wu | `classic2013`、`balance`、`balance_ext` | 牌差 / 利用废牌 | 制衡、任能 | auto-draft |
| 孙权-竞（sunquan_jing） | 4 / male / wu | `brawl` | 牌差 / 利用废牌 | 制衡、任能 | auto-draft |

## 技能组与差异

### 制衡（sunquan_zhiheng）

- 孙权-竞（sunquan_jing） · `sunquan_jing_zhiheng`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置任意张牌，然后摸等量的牌。若己方有角色阵亡且你以此法弃置了全部的手牌，你额外摸X张牌（X为己方阵营阵亡武将数）。
  - 引用：实现 14 处（`src/engine/general-meta.ts`×7、`src/engine/game-actions/skill-use.ts`×6、`src/engine/hand-tendency.ts`×1）；AI 6 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×2、`src/engine/ai-skill-option.ts`×1）；检查 33 处（`checks/engine/_checks-zhugeliang-sp.ts`×6、`checks/engine/_checks-skills-3b.ts`×5、`checks/engine/_checks-phase-limit-95.ts`×4 等 11 个文件）；登记：否
- 孙权（sunquan） · `sunquan_zhiheng`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可弃置若干张牌，然后摸等量的牌。
  - 引用：实现 10 处（`src/engine/general-meta.ts`×7、`src/engine/game-actions/skill-use.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 4 处（`src/engine/local-ai.ts`×2、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai-play.ts`×1）；检查 24 处（`checks/engine/_checks-zhugeliang-sp.ts`×6、`checks/engine/_checks-skills-7.ts`×3、`checks/engine/_limited-offer-check.ts`×3 等 11 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 任能（sunquan_renneng）

- 孙权-竞（sunquan_jing） · `sunquan_jing_renneng`（被动技（passive）；on_used_as_target；主公技）
  - 权威描述：主公技，其他吴势力角色的出牌阶段，其可以将装备区的一张牌交给你。
  - 引用：实现 6 处（`src/engine/game-actions/lord-skills.ts`×3、`src/engine/general-playbook.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 4 处（`src/engine/local-ai-play-candidates.ts`×3、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-state.ts`×3、`checks/engine/_skill-confirm-policy.ts`×2）；登记：否
- 孙权（sunquan） · `sunquan_renneng`（被动技（passive）；on_used_as_target；主公技）
  - 权威描述：主公技，其他吴势力角色的出牌阶段，其可以将装备区的一张牌交给你。
  - 引用：实现 4 处（`src/engine/game-actions/lord-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/general-playbook.ts`×1）；AI 3 处（`src/engine/local-ai-play-candidates.ts`×3）；检查 4 处（`checks/engine/_checks-brawl-state.ts`×2、`checks/engine/_skill-confirm-policy.ts`×2）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 制衡不是无脑全换：优先换掉卡手的废牌、多余基本牌和用不出去的装备，保留杀/闪/桃/无懈及关键锦囊；手牌质量高时少换或不换，手牌差时再大量制衡找关键牌。
- 制衡时机：先使用能稳定生效的牌（装备、无中、顺手等）再制衡，避免把已打出的收益浪费；需要找桃/闪保命时可提前制衡全部废牌；残局不要为贪牌把防御换空。
- 标孙权/孙权-竞：制衡弃置全部手牌且已方有角色阵亡时可额外摸阵亡数张，残局手牌打空后制衡能补更多牌；有装备/关键牌要留时不要强行清空。
- 任能：主公技，其他吴势力角色可将装备区一张牌交给你；优先让队友把关键装备给你（连弩、防具、距离），无主公位模式不生效。
- 定位：单挑/残局强，靠制衡找关键牌；怕被拆迁/压血线，手牌上限就是生命线，回合外至少留闪/桃。
- 制衡可以弃置装备区牌：废装备/卡距离装备可换掉，但关键防具和武器不要随便换。
- 主公位有救援/吴势力配合时更稳，反贼位需要隐藏意图、后手制衡找爆发。

来源：[孙权使用攻略（三国杀官方社区）](https://club.sanguosha.com/thread-15800-1-1.html)、[孙权玩法解析（3DM手游）](https://shouyou.3dmgame.com/gl/51076.html)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孙权、孙权-竞）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 制衡**（孙权、孙权-竞）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 制衡**（孙权、孙权-竞）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 制衡**（孙权、孙权-竞）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 任能**（孙权、孙权-竞）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **模式 · 任能**（孙权、孙权-竞）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 孙权（sunquan）

- 定位：牌差 / 利用废牌
- 体力/性别/势力：4 / male / wu
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：制衡（`sunquan_zhiheng`）、任能（`sunquan_renneng`）

### 孙权-竞（sunquan_jing）

- 定位：牌差 / 利用废牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：竞（基武将：孙权（sunquan））
- 副标签：额外摸牌
- 技能：制衡（`sunquan_jing_zhiheng`）、任能（`sunquan_jing_renneng`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunquan
```
