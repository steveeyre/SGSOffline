---
schema: 3
id: guojia_mou
name: 谋郭嘉
status: auto-draft
sourceHash: 0836fc851027c14378967eb806ae5dc6a0f3315426e02efb7da119833e5da30f
---

# 谋郭嘉（guojia_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋郭嘉（guojia_mou）
- 定位：辅助 / 受伤补牌
- 合并形态数：1
- 审校优先级：12（变体（谋）；无检查引用：遗计）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`0836fc851027`
- 同族其他技能组（技能组不同，不合并）：[郭嘉 / 界郭嘉（guojia）](../generals/guojia&guojia_jie.md)、[SP郭嘉（guojia_sp）](../generals/guojia_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 天妒**：「天妒」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 天妒**：「天妒」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **给牌目标 · 遗计**：「遗计」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **卖血安全线 · 遗计**：「遗计」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋郭嘉（guojia_mou） | 3 / male / wei | `brawl` | 辅助 / 受伤补牌 | 天妒、遗计 | auto-draft |

## 技能组与差异

### 天妒（guojia_mou_tiandu）

- 谋郭嘉（guojia_mou） · `guojia_mou_tiandu`（主动技（active）；on_action_start）
  - 权威描述：转换技，出牌阶段开始时：阳，你可以弃置两张手牌，视为使用一张普通锦囊牌；阴，你判定并获得判定牌，若判定结果与你本局游戏内发动此技能弃置过的牌的其中一种花色相同，你受到1点无来源伤害。
  - 引用：实现 5 处（`src/engine/game-actions/guojia-mou-skills.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/conversion-skill.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-engine-rules.ts`×4、`checks/engine/_checks-guojia-mou.ts`×3、`checks/engine/_checks-preselect-three.ts`×2）；登记：否
- 文本一致性：一致

### 遗计（guojia_mou_yiji）

- 谋郭嘉（guojia_mou） · `guojia_mou_yiji`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：①当你受到1点伤害后，你可以摸两张牌，然后你可以将至多等量张手牌分配给其他角色；②当你每轮首次进入濒死状态时，你可以摸两张牌，然后你可以将至多等量张牌交给一名其他角色。
  - 引用：实现 5 处（`src/engine/game-actions/damage-triggers.ts`×1、`src/engine/game-actions/guojia-mou-skills.ts`×1、`src/engine/game-actions/guojia-skills.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋郭嘉）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 天妒**（谋郭嘉）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 天妒**（谋郭嘉）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 天妒**（谋郭嘉）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **结算 · 天妒**（谋郭嘉）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 天妒**（谋郭嘉）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 遗计**（谋郭嘉）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 遗计**（谋郭嘉）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋郭嘉（guojia_mou）

- 定位：辅助 / 受伤补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：谋（基武将：郭嘉（guojia））
- 副标签：任意锦囊牌
- 技能：天妒（`guojia_mou_tiandu`）、遗计（`guojia_mou_yiji`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guojia_mou
```
