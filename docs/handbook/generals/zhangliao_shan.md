---
schema: 3
id: zhangliao_shan
name: 闪张辽
status: auto-draft
sourceHash: 53bc4a12ea3b90e137cf739ccef157c75be224a1465ea9bcc17cdcb64e4ccb16
---

# 闪张辽（zhangliao_shan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：闪张辽（zhangliao_shan）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：13（变体（闪）；长文本技能：突围）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`53bc4a12ea3b`
- 同族其他技能组（技能组不同，不合并）：[张辽 / 界张辽（zhangliao）](../generals/zhangliao&zhangliao_jie.md)、[谋张辽（zhangliao_mou）](../generals/zhangliao_mou.md)、[神张辽（zhangliao_shen）](../generals/zhangliao_shen.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 整兵**：「整兵」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 整兵**：「整兵」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **卖血安全线 · 突围**：「突围」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **转化优先级 · 突围**：「突围」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 闪张辽（zhangliao_shan） | 4 / male / qun | `brawl` | 控制 / 减少手牌 | 整兵、突围 | auto-draft |

## 技能组与差异

### 整兵（zhangliao_shan_zhengbing）

- 闪张辽（zhangliao_shan） · `zhangliao_shan_zhengbing`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：群势力技，出牌阶段限三次，你可以重铸一张牌：若此牌为【杀】，本回合你的手牌上限+2；【闪】，你摸一张牌；【桃】或【酒】，你视为使用此牌。若以上效果你均触发过，你变更势力至魏。
  - 引用：实现 5 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/game-state.ts`×1、`src/engine/hand-tendency.ts`×1 等 4 个文件）；AI 5 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-skills-3b.ts`×4、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-1.ts`×1 等 4 个文件）；登记：是
- 文本一致性：一致

### 突围（zhangliao_shan_tuwei）

- 闪张辽（zhangliao_shan） · `zhangliao_shan_tuwei`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：魏势力技，出牌阶段每名角色限一次，你可以获得攻击范围内任意名角色各一张牌，然后你使用的下一张牌无次数限制。此阶段内你对其造成伤害后，你视为未对其发动过此技能。本回合结束时，这些角色中本回合未受到过伤害的角色各获得你一张牌。
  - 引用：实现 4 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/control.ts`×1 等 4 个文件）；AI 5 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-3b.ts`×4、`checks/engine/_checks-skills-1.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪张辽）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 整兵**（闪张辽）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 整兵**（闪张辽）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 整兵**（闪张辽）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **回复 · 整兵**（闪张辽）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 突围**（闪张辽）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 突围**（闪张辽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 突围**（闪张辽）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 突围**（闪张辽）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 闪张辽（zhangliao_shan）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：闪（基武将：张辽（zhangliao））
- 副标签：牌差/偷牌
- 技能：整兵（`zhangliao_shan_zhengbing`）、突围（`zhangliao_shan_tuwei`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangliao_shan
```
