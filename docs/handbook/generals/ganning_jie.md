---
schema: 3
id: ganning_jie
name: 界甘宁
status: auto-draft
sourceHash: 5b10fd0c25f06925bbcda16905eab3e954ebc23cec28c79c7832897da4d6cfdc
---

# 界甘宁（ganning_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界甘宁（ganning_jie）
- 定位：牌差 / 破坏手牌
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`5b10fd0c25f0`
- 同族其他技能组（技能组不同，不合并）：[甘宁（ganning）](../generals/ganning.md)、[SP甘宁（ganning_sp）](../generals/ganning_sp.md)、[神甘宁（ganning_shen）](../generals/ganning_shen.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/ganning_jie.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界甘宁（ganning_jie） | 4 / male / wu | `balance`、`balance_ext`、`brawl` | 牌差 / 破坏手牌 | 奇袭、奋威 | auto-draft |

## 技能组与差异

### 奇袭（ganning_jie_qixi）

- 界甘宁（ganning_jie） · `ganning_jie_qixi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置一名角色区域内的一张牌，然后你可以弃置一张黑色牌并复原此技能。
  - 引用：实现 1 处（`src/engine/game-actions/ganning-jie-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-zhouyu-jie.ts`×4、`checks/engine/_checks-ai.ts`×1、`checks/engine/_checks-engine-rules.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 奋威（ganning_fenwei）

- 界甘宁（ganning_jie） · `ganning_jie_fenwei`（限定技（limited）；使用牌时（on_use_card））
  - 权威描述：限定技，当一张锦囊牌指定多个目标后，你可以令此牌对其中任意个目标无效，此牌结算后，再对其余目标额外结算一次。
  - 引用：实现 7 处（`src/engine/game-actions/respond-skill-activate.ts`×3、`src/engine/game-actions/card-play-tricks.ts`×2、`src/engine/game-actions/respond-confirm-cases.ts`×2）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-core.ts`×8、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 奇袭出牌阶段限一次：弃置一名角色区域内一张牌；随后可再弃一张黑色牌复原此技能，一回合内连续拆牌。
- 开局不要把黑色手牌全当拆桥用；留黑牌给后位队友被乐/兵时拆判定区，价值更大。
- 奋威为限定技，每局只发动一次：队友开五谷丰登、桃园结义、南蛮入侵等多目标锦囊时，令敌方目标无效，结算后其余目标额外结算一次；关键团战才交，平时保留。
- 奇袭不是锁定技，黑色乐不思蜀、南蛮入侵、决斗等按原牌面使用往往比当拆桥价值大，权衡后再决定。
- 拆牌优先集火目标的防具、+1马、桃/闪/无懈和延时锦囊；不要拆无关紧要的废牌。
- 复原奇袭要再弃一张黑牌；手牌不溢出时保留红色闪、桃、无懈，黑杀、黑装备、黑锦囊才拿去拆，不要为连续拆牌空城。
- 牌序先拆防具/距离再出杀保证命中；队友被贴兵乐时优先帮拆判定区。

来源：[界甘宁使用技巧（站点：三国杀OL官网）](https://www.sanguosha.com/news/20141104_1527_2614)、[锦帆游侠甘宁攻略（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=1441545)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界甘宁）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 奇袭**（界甘宁）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 奇袭**（界甘宁）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 奇袭**（界甘宁）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 奇袭**（界甘宁）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 奋威**（界甘宁）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 奋威**（界甘宁）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 奋威**（界甘宁）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **边界 · 奋威**（界甘宁）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 通用逻辑

- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界甘宁（ganning_jie）

- 定位：牌差 / 破坏手牌
- 体力/性别/势力：4 / male / wu
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：界（基武将：甘宁（ganning））
- 副标签：防御/团队保护
- 技能：奇袭（`ganning_jie_qixi`）、奋威（`ganning_jie_fenwei`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=ganning_jie
```
