---
schema: 3
id: caifuren
name: 蔡夫人 / 界蔡夫人
status: auto-draft
sourceHash: 832c5389f84b8b6ec7b923d13a682bb78e4d343b1811b44800554a7e2ddc30d4
---

# 蔡夫人 / 界蔡夫人（caifuren）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：蔡夫人（caifuren）、界蔡夫人（caifuren_jie）
- 定位：控制 / 影响手牌；直伤 / 技能直伤
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`832c5389f84b`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/caifuren.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 蔡夫人（caifuren） | 3 / female / qun | `balance_ext` | 控制 / 影响手牌 | 窃听、献州 | auto-draft |
| 界蔡夫人（caifuren_jie） | 3 / female / qun | `brawl` | 直伤 / 技能直伤 | 窃听、献州 | auto-draft |

## 技能组与差异

### 窃听（caifuren_qieting）

- 界蔡夫人（caifuren_jie） · `caifuren_jie_qieting`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：其他角色的回合结束时，若其本回合没有对其他角色造成过伤害，你可以选择一项（若其本回合没有对其他角色使用过牌，则改为至多两项）：1.将其装备区里的一张牌置入你的装备区；2.摸一张牌。
  - 引用：实现 11 处（`src/engine/turn-end-phase.ts`×4、`src/engine/game-actions/options.ts`×2、`src/engine/game-actions/respond-common.ts`×2 等 6 个文件）；AI 4 处（`src/engine/ai-skill-option.ts`×2、`src/engine/local-ai.ts`×2）；检查 9 处（`checks/engine/_checks-spec-optional-10.ts`×2、`checks/engine/_checks-spec-optional-42.ts`×2、`checks/engine/_skill-confirm-policy.ts`×2 等 5 个文件）；登记：否
- 蔡夫人（caifuren） · `caifuren_qieting`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：其他角色的回合结束时，若其本回合没有对其他角色使用过牌，你可以选择一项：1.将其装备区里的一张牌置入你的装备区；2.摸一张牌。
  - 引用：实现 7 处（`src/engine/turn-end-phase.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/options.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-spec-optional-10.ts`×2、`checks/engine/_skill-confirm-policy.ts`×2、`checks/engine/_checks-core.ts`×1 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 献州（caifuren_xianzhou）

- 蔡夫人（caifuren）、界蔡夫人（caifuren_jie） · `caifuren_xianzhou`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可以将装备区里的所有牌交给一名其他角色，然后该角色选择一项：1.令你回复X点体力；2.对其攻击范围内的至多X名角色各造成1点伤害（X为你交给其的牌数）。
  - 引用：实现 13 处（`src/engine/game-actions/skill-use.ts`×5、`src/engine/general-meta.ts`×2、`src/engine/activation-preselect.ts`×1 等 8 个文件）；AI 7 处（`src/engine/local-ai-play.ts`×4、`src/engine/ai-skill-option.ts`×1、`src/engine/ai-synergy.ts`×1 等 4 个文件）；检查 1 处（`checks/engine/_checks-spec-optional-50.ts`×1）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 窃听在其他角色回合结束时触发：标蔡夫人要求其本回合未对其他角色使用过牌；界蔡夫人放宽为未对其他角色造成过伤害，且若其本回合未对其他角色使用过牌，可执行至多两项。两形态框架相同，仅触发条件与可选项数不同，界版发动频率更高。
- 窃听多发生在对手断杀、蓄爆或被乐的回合；满足条件时优先拿敌方进攻距离、防具等装备牌，自己防御缺口大、缺闪桃时再选摸一张牌。
- 献州为限定技：出牌阶段把装备区所有牌交给一名其他角色，由该角色选择令你回复X点体力，或对其攻击范围内至多X名角色各造成1点伤害（X为交出的装备数）；被乐不思蜀跳过出牌阶段时无法发动。
- 先存装备不要急着交；残局补刀敌方核心、或队伍需要回血时再交，优先交给攻击范围大、自保能力强的己方核心或装备流队友。
- 装备只有1张时献州收益有限，尽量攒到2~3张装备再发动；交出的是装备区牌，手牌里的装备不算数，平时注意把装备牌及时装备上去。
- 献州把窃听摸来的装备集中交给有可观攻击范围且能自保的队友，可与装备流队友形成配合：队友选择回血即“你得装备我回血”，选择伤害则成为强命补刀技。
- 伤害结算以受牌队友的攻击范围为准，不是蔡夫人的；蔡夫人残血且在队友攻击范围内时，队友也可借伤害选项收掉残血目标。
- 窃听克制摸牌白与不动白：对手整回合空过、不出牌不打人的回合最容易触发；拿牌时优先剥夺敌方距离与防具，其次才是自己摸牌补防御。

来源：[襄江的蒲苇——蔡夫人武将攻略（站点：高手游）](https://www.gaoshouyou.com/zhuanqu/935323.html)、[【武将攻略】襄江的蒲苇——蔡夫人（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&ordertype=1&page=2&tid=64579)、[三国杀:蔡夫人 武将词条（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E8%94%A1%E5%A4%AB%E4%BA%BA)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（蔡夫人）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 窃听**（蔡夫人、界蔡夫人）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 献州**（蔡夫人、界蔡夫人）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 献州**（蔡夫人、界蔡夫人）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 献州**（蔡夫人、界蔡夫人）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **目标 · 献州**（蔡夫人、界蔡夫人）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **回复 · 献州**（蔡夫人、界蔡夫人）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **复用 · 献州**（蔡夫人）：与 界蔡夫人 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **定位**（界蔡夫人）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **复用 · 献州**（界蔡夫人）：与 蔡夫人 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 蔡夫人（caifuren）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / female / qun
- 将池：`balance_ext`
- 变体关系：无
- 技能：窃听（`caifuren_qieting`）、献州（`caifuren_xianzhou`）

### 界蔡夫人（caifuren_jie）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：界（基武将：蔡夫人（caifuren））
- 技能：窃听（`caifuren_jie_qieting`）、献州（`caifuren_xianzhou`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caifuren
```
