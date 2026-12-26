---
schema: 3
id: jiangwan_jing
name: 蒋琬-竞
status: auto-draft
sourceHash: 2ed5ba4a283c102ef80b2b4c41c996fd30744fc4d655cc1f48e8567ccdc3ef9f
---

# 蒋琬-竞（jiangwan_jing）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：蒋琬-竞（jiangwan_jing）
- 定位：回复
- 合并形态数：1
- 审校优先级：11（变体（竞））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`2ed5ba4a283c`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 生息**：「生息」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 蒋琬-竞（jiangwan_jing） | 3 / male / shu | `brawl` | 回复 | 生息、守成、尽瘁 | auto-draft |

## 技能组与差异

### 生息（jiangwan_shengxi）

- 蒋琬-竞（jiangwan_jing） · `jiangwan_jing_shengxi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：一名角色回合结束时，若其已受伤，你可以弃置其X张牌，然后其回复1点体力（X为其已损失的体力值）。
  - 引用：实现 6 处（`src/engine/turn-end-phase.ts`×3、`src/engine/game-actions/options.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×1）；AI 3 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-2.ts`×2、`checks/engine/_checks-spec-optional-12.ts`×2、`checks/engine/_legal-check.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 守成（jiangwan_shoucheng）

- 蒋琬-竞（jiangwan_jing） · `jiangwan_jing_shoucheng`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当一名角色于其出牌阶段外失去最后的手牌后，你可以令其摸一张牌。
  - 引用：实现 4 处（`src/engine/game-actions/skill-core.ts`×3、`src/engine/game-actions/options.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-12.ts`×2、`checks/engine/_checks-skills-2.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 尽瘁（jiangwan_jincui）

- 蒋琬-竞（jiangwan_jing） · `jiangwan_jing_jincui`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可以与一名其他角色交换位置且你失去X点体力（X为你当前体力值-本局发动“生息”的次数，X不小于0。统率三军模式中，此调整不影响行动顺序）。
  - 引用：实现 4 处（`src/engine/game-actions/card-play-tail.ts`×3、`src/engine/game-actions/skill-use.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-3.ts`×4、`checks/engine/_limited-offer-check.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 尽瘁为限定技，出牌阶段可与一名其他角色交换位置，你失去X点体力（X=当前体力值-本局发动“生息”次数，X不小于0）；生息发动次数越多，尽瘁崩血越少，前期先用生息铺垫再交限定技。
- 尽瘁交换座次相当于换位放权/放逐：换位后下一动作按新座次进行；2v2可与对家换位给队友抢动，后置位可把下家敌人换到后面。
- 卖血安全线：3血脆皮，若本局生息没发动过、当前血量又低，不要为换位硬开尽瘁，避免直接濒死。
- 使用时机：尽瘁只在出牌阶段发动，残局需要调整行动顺序、把核心队友顶到前面或把敌人压到后面时再交；这是本局一次性技能，不要在优势局白交。
- 守成：一名角色于其出牌阶段外（回合外）失去最后的手牌后，可令其摸一张牌；优先补被拆顺、连营断档的队友，保证其回合外不断防。
- 守成只救回合外断档：队友在自己出牌阶段内就打空手牌，回合结束时不再触发；补牌优先给握有龙胆、武圣、看破等回合外可转化技能的队友，摸上来的牌立刻能用。

来源：[三国杀蒋琬技能解析：尽瘁换座次与扣血机制（站点：网易订阅）](https://www.163.com/dy/article/KJTIKE070546I6UX.html)、[国战蜀国专属武将蒋琬费祎攻略：守成补连营（站点：三国杀移动版官网）](https://www.sanguosha.cn/index.php/pc/guide-info-90.html)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（蒋琬-竞）：桃与回复优先保证自己/核心队友不进斩杀线，注意手牌上限与溢出。
- **时机 · 生息**（蒋琬-竞）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 生息**（蒋琬-竞）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **回复 · 生息**（蒋琬-竞）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 守成**（蒋琬-竞）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 尽瘁**（蒋琬-竞）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 尽瘁**（蒋琬-竞）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 尽瘁**（蒋琬-竞）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 蒋琬-竞（jiangwan_jing）

- 定位：回复
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：竞（未找到同名基武将，按独立卡处理）
- 技能：生息（`jiangwan_jing_shengxi`）、守成（`jiangwan_jing_shoucheng`）、尽瘁（`jiangwan_jing_jincui`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=jiangwan_jing
```
