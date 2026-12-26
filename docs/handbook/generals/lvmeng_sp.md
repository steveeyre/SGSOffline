---
schema: 3
id: lvmeng_sp
name: SP吕蒙
status: auto-draft
sourceHash: edd497d879b16e286c506fbfad69a05b653c76eba98b5ed78c541a2c79a3520e
---

# SP吕蒙（lvmeng_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP吕蒙（lvmeng_sp）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：16（变体（SP）；无检查引用：克己）
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`edd497d879b1`
- 同族其他技能组（技能组不同，不合并）：[界吕蒙（lvmeng_jie）](../generals/lvmeng_jie.md)、[谋吕蒙（lvmeng_mou）](../generals/lvmeng_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 克己**：「克己」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 克己**：「克己」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **发动时机 · 博图**：「博图」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **使用时机 · 揭江**：「揭江」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **发动时机 · 揭江**：「揭江」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP吕蒙（lvmeng_sp） | 4 / male / wu | `brawl` | 牌差 / 多摸牌 | 克己、博图、揭江 | auto-draft |

## 技能组与差异

### 克己（lvmeng_sp_keji）

- SP吕蒙（lvmeng_sp） · `lvmeng_sp_keji`（主动技（active）；弃牌阶段（on_discard））
  - 权威描述：弃牌阶段，若你本回合未使用过【杀】，你可以弃置一张牌，将此阶段改为摸牌阶段。
  - 引用：实现 1 处（`src/engine/game-actions/sunquan-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 博图（lvmeng_sp_botu）

- SP吕蒙（lvmeng_sp） · `lvmeng_sp_botu`（主动技（active）；回合结束时（on_turn_end））
  - 权威描述：每轮限一次，回合结束时，若本回合有四种花色的牌进入弃牌堆，你可以执行一个额外回合。
  - 引用：实现 1 处（`src/engine/game-actions/sunquan-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_rule-reconcile-check.ts`×1）；登记：否
- 文本一致性：一致

### 揭江（lvmeng_sp_jiejiang）

- SP吕蒙（lvmeng_sp） · `lvmeng_sp_jiejiang`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可以减1点体力上限，然后将“克己”“博图”中的“1”改为“2”。
  - 引用：实现 1 处（`src/engine/game-actions/sunquan-sp-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_limited-offer-check.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP吕蒙）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 克己**（SP吕蒙）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 克己**（SP吕蒙）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 博图**（SP吕蒙）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 博图**（SP吕蒙）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 博图**（SP吕蒙）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 揭江**（SP吕蒙）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 揭江**（SP吕蒙）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 揭江**（SP吕蒙）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP吕蒙（lvmeng_sp）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：克己（`lvmeng_sp_keji`）、博图（`lvmeng_sp_botu`）、揭江（`lvmeng_sp_jiejiang`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lvmeng_sp
```
