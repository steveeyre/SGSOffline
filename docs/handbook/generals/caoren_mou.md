---
schema: 3
id: caoren_mou
name: 谋曹仁
status: auto-draft
sourceHash: 8596a7d98c775e871d48f4a0c47078fc8c1dd3fad30cdf9ae3312dbb78168ba5
---

# 谋曹仁（caoren_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋曹仁（caoren_mou）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：11（变体（谋））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`8596a7d98c77`
- 同族其他技能组（技能组不同，不合并）：[曹仁（caoren）](../generals/caoren.md)、[SP曹仁（caoren_sp）](../generals/caoren_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 据守**：「据守」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 据守**：「据守」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **卖血安全线 · 解围**：「解围」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 解围**：「解围」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋曹仁（caoren_mou） | 4 / male / wei | `brawl` | 防御 / 团队保护 | 据守、解围 | auto-draft |

## 技能组与差异

### 据守（caoren_mou_jushou）

- 谋曹仁（caoren_mou） · `caoren_mou_jushou`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：①出牌阶段限一次，若你的武将牌正面朝上，你可以翻面，然后你弃置至多两张牌并获得等量的“护甲”，若弃置的牌为装备牌，你可以改为使用之；②你可以将装备区里的一张牌当【无懈可击】使用。
  - 引用：实现 11 处（`src/engine/game-actions/skill-resolve.ts`×5、`src/engine/game-actions/respond-batch.ts`×2、`src/engine/game-actions/skill-asks.ts`×2 等 5 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-zero-assert.ts`×3、`checks/engine/_checks-phase-limit-95.ts`×2）；登记：是
- 文本一致性：一致

### 解围（caoren_mou_jiewei）

- 谋曹仁（caoren_mou） · `caoren_mou_jiewei`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：①当你受到伤害后，若你的武将牌背面朝上，你可以选择一项：1.翻面；2.获得1点“护甲”；②当你的武将牌从背面翻至正面时，你摸等同于你“护甲”值的牌，并可以弃置一张牌，然后移动场上的一张牌。
  - 引用：实现 9 处（`src/engine/game-actions/caoren-skills.ts`×5、`src/engine/game-actions/respond-tail.ts`×1、`src/engine/general-meta.ts`×1 等 5 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-core.ts`×3、`checks/engine/_checks-spec-optional-7.ts`×2）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋曹仁）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 据守**（谋曹仁）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 据守**（谋曹仁）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 据守**（谋曹仁）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 据守**（谋曹仁）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **时机 · 解围**（谋曹仁）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 解围**（谋曹仁）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 解围**（谋曹仁）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋曹仁（caoren_mou）

- 定位：防御 / 团队保护
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：谋（基武将：曹仁（caoren））
- 技能：据守（`caoren_mou_jushou`）、解围（`caoren_mou_jiewei`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caoren_mou
```
