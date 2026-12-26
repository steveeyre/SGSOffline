---
schema: 3
id: zhangjiao_zhi
name: 志张角
status: auto-draft
sourceHash: 45c60fb637b04c8360d2191e3be85e60cbc118589cbbda68d76fe3141d5c2c11
---

# 志张角（zhangjiao_zhi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：志张角（zhangjiao_zhi）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：10（长文本技能：众信）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`45c60fb637b0`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 众信**：「众信」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **卖血安全线 · 众信**：「众信」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **卖血安全线 · 天启**：「天启」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 天启**：「天启」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 志张角（zhangjiao_zhi） | 3 / male / qun | `brawl` | 控制 / 影响手牌 | 众信、天启 | auto-draft |

## 技能组与差异

### 众信（zhangjiao_zhi_zhongxin）

- 志张角（zhangjiao_zhi） · `zhangjiao_zhi_zhongxin`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你使用非装备牌结算结束后，可令一名其他角色获得此牌并选择本回合未选择过的一项（每种牌名限一次）：1.令其交给你一张牌名不同的牌；2.令你获得其手牌中所有“众信”记录牌名的牌；3.令其本回合受到的伤害+1；4.强攻：记录一个基本牌名。【选择强攻时先执行强攻效果，然后依次执行其余选项，执行完毕后须选择除强攻外的一项将其删除；当选项仅剩强攻和另一项时无法选择强攻。】
  - 引用：实现 10 处（`src/engine/game-actions/zhangjiao-zhi-skills.ts`×4、`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×2 等 5 个文件）；AI 3 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-9.ts`×4）；登记：是
- 文本一致性：一致

### 天启（zhangjiao_zhi_tianqi）

- 志张角（zhangjiao_zhi） · `zhangjiao_zhi_tianqi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择一名角色，将其手牌中本回合被使用过牌名的牌置于其武将牌上，直到其下一次受到伤害。若其因此放置了众信记录牌名的牌或所有手牌，你可以令其将手牌摸至体力上限。
  - 引用：实现 6 处（`src/engine/game-actions/zhangjiao-zhi-skills.ts`×5、`src/engine/game-actions/respond-target-pick.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-9.ts`×4、`checks/engine/_checks-phase-limit-95.ts`×2）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（志张角）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 众信**（志张角）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 众信**（志张角）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 天启**（志张角）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 天启**（志张角）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 志张角（zhangjiao_zhi）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：众信（`zhangjiao_zhi_zhongxin`）、天启（`zhangjiao_zhi_tianqi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangjiao_zhi
```
