---
schema: 3
id: ganning_sp
name: SP甘宁
status: auto-draft
sourceHash: 16f00141d03c68f6b8a52b22209d791f2225dcdb2a10048fb461379b8924e622
---

# SP甘宁（ganning_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP甘宁（ganning_sp）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：9（变体（SP））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`16f00141d03c`
- 同族其他技能组（技能组不同，不合并）：[甘宁（ganning）](../generals/ganning.md)、[界甘宁（ganning_jie）](../generals/ganning_jie.md)、[神甘宁（ganning_shen）](../generals/ganning_shen.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/ganning_sp.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP甘宁（ganning_sp） | 4 / male / wu | `brawl` | 控制 / 减少手牌 | 奇袭、奋威 | auto-draft |

## 技能组与差异

### 奇袭（ganning_sp_qixi）

- SP甘宁（ganning_sp） · `ganning_sp_qixi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每回合限一次，你可以将一张牌当【过河拆桥】使用。结算期间，每有一张黑色牌置入弃牌堆，此技能本回合可发动次数+1。
  - 引用：实现 2 处（`src/engine/game-actions/zhugeliang-sp-skills.ts`×1、`src/engine/skill-state.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-zhugeliang-sp.ts`×2、`checks/engine/_checks-engine-rules.ts`×1）；登记：否
- 文本一致性：一致

### 奋威（ganning_sp_fenwei）

- SP甘宁（ganning_sp） · `ganning_sp_fenwei`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以使用X张本回合置入弃牌堆的【杀】（X为“奇袭”的可发动次数）。
  - 引用：实现 6 处（`src/engine/game-actions/zhugeliang-sp-skills.ts`×5、`src/engine/activation-preselect.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-21.ts`×2、`checks/engine/_checks-zhugeliang-sp.ts`×2）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 奇袭每回合初始限一次，结算期间每有一张黑色牌置入弃牌堆，本回合可发动次数+1；先多用黑牌过牌、弃置攒够次数，再集中拆迁。
- 奇袭拆迁目标优先级：先破集火目标的防具、防御马与关键手牌；手牌多的人拆一张影响小，手牌少的人优先破防。
- 发动时机：出牌阶段先拆关键防御再出杀；敌方握有桃、无懈时优先拆掉，避免关键救援被打断。
- 奋威在结束阶段回收本回合置入弃牌堆的杀，数量等于奇袭可发动次数；回合内注意保留本回合用过的杀，不要提前打光。
- 奇袭可用装备区黑牌发动；自身兼顾拆牌与进攻时，先留杀闪再拆，避免拆完空手挨集火。

来源：[锦帆游侠甘宁拆迁思路（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=1441545)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP甘宁）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 奇袭**（SP甘宁）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 奇袭**（SP甘宁）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 奇袭**（SP甘宁）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 奋威**（SP甘宁）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 通用逻辑

- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP甘宁（ganning_sp）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：SP（基武将：甘宁（ganning））
- 技能：奇袭（`ganning_sp_qixi`）、奋威（`ganning_sp_fenwei`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=ganning_sp
```
