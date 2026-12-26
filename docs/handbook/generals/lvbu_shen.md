---
schema: 3
id: lvbu_shen
name: 神吕布
status: auto-draft
sourceHash: fe5a008a00bd3fe52242384ca1d327e88265c093e39b24773aef805b5aad4c6d
---

# 神吕布（lvbu_shen）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：神吕布（lvbu_shen）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：17（变体（神）；长文本技能：无前）
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`fe5a008a00bd`
- 同族其他技能组（技能组不同，不合并）：[吕布 / 界吕布 / 吕布-竞（lvbu）](../generals/lvbu&lvbu_jie&lvbu_jing.md)、[谋吕布（lvbu_mou）](../generals/lvbu_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 狂暴**：「狂暴」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **转化优先级 · 无谋**：「无谋」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 无前**：「无前」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **发动时机 · 神愤**：「神愤」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 神愤**：「神愤」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 神吕布（lvbu_shen） | 5 / male / qun | `brawl` | 菜刀 / 强中 | 狂暴、无谋、无前、神愤 | auto-draft |

## 技能组与差异

### 狂暴（shenlvbu_kuangbao）

- 神吕布（lvbu_shen） · `shenlvbu_kuangbao`（锁定技（locked）；on_game_start）
  - 权威描述：锁定技，①游戏开始时，你获得2个“暴怒”标记；②当你造成或受到1点伤害后，你获得1个“暴怒”标记。
  - 引用：实现 2 处（`src/engine/game-actions/lvbu-shen-skills.ts`×1、`src/engine/game-actions/zhugeliang-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-lvbu-shen.ts`×1）；登记：否
- 文本一致性：一致

### 无谋（lvbu_shen_wumou）

- 神吕布（lvbu_shen） · `lvbu_shen_wumou`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你的普通锦囊牌只能当作普通【杀】使用或者打出；你以此法使用的【杀】指定的目标数等同于转化前普通锦囊牌指定的目标。
  - 引用：实现 2 处（`src/engine/game-actions/card-play-tail.ts`×1、`src/engine/game-actions/lvbu-shen-skills.ts`×1）；AI 3 处（`src/engine/ai-respond-helpers.ts`×1、`src/engine/local-ai-play.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-lvbu-shen.ts`×1、`checks/engine/_import-guard-check.ts`×1）；登记：否
- 文本一致性：一致

### 无前（lvbu_shen_wuqian）

- 神吕布（lvbu_shen） · `lvbu_shen_wuqian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：①出牌阶段，你可以移去2个“暴怒”标记令一名角色防具牌失效且你获得技能“无双”，直至你下次使用伤害类卡牌未造成伤害；②你使用【杀】的次数+X（X为当前被“无双”的角色数）；③结束阶段，若你的手牌中没有伤害类卡牌，你从牌堆或者弃牌堆中获得一张伤害类卡牌。
  - 引用：实现 2 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/lvbu-shen-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-lvbu-shen.ts`×2、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 神愤（lvbu_shen_shenfen）

- 神吕布（lvbu_shen） · `lvbu_shen_shenfen`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以移去6个“暴怒”标记，对所有其他角色各造成1点伤害，然后这些角色依次弃置装备区里的所有牌并依次弃置四张手牌，若如此做，你翻面。
  - 引用：实现 1 处（`src/engine/game-actions/lvbu-shen-skills.ts`×1）；AI 8 处（`src/engine/local-ai-play.ts`×6、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-lvbu-shen.ts`×4、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（神吕布）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 狂暴**（神吕布）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **机制 · 无谋**（神吕布）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 无谋**（神吕布）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 无前**（神吕布）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **时机 · 神愤**（神吕布）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 神愤**（神吕布）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 神愤**（神吕布）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 神愤**（神吕布）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 神吕布（lvbu_shen）

- 定位：菜刀 / 强中
- 体力/性别/势力：5 / male / qun
- 将池：`brawl`
- 变体关系：神（基武将：吕布（lvbu））
- 技能：狂暴（`shenlvbu_kuangbao`）、无谋（`lvbu_shen_wumou`）、无前（`lvbu_shen_wuqian`）、神愤（`lvbu_shen_shenfen`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lvbu_shen
```
