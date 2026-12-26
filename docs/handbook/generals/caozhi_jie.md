---
schema: 3
id: caozhi_jie
name: 界曹植
status: auto-draft
sourceHash: b177f9a5422b0bc289ff024140878f383b589b1c2fc9c46433a2310d5f75f6e5
---

# 界曹植（caozhi_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界曹植（caozhi_jie）
- 定位：牌差 / 利用废牌
- 合并形态数：1
- 审校优先级：15（变体（界）；长文本技能：酒诗）
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`b177f9a5422b`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 落英**：「落英」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **卖血安全线 · 酒诗**：「酒诗」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **转化优先级 · 酒诗**：「酒诗」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **卖血安全线 · 成章**：「成章」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 成章**：「成章」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界曹植（caozhi_jie） | 3 / male / wei | `brawl` | 牌差 / 利用废牌 | 落英、酒诗、成章 | auto-draft |

## 技能组与差异

### 落英（caozhi_luoying）

- 界曹植（caozhi_jie） · `caozhi_jie_luoying`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当其他角色的牌因判定或弃置而置入弃牌堆时，你可以获得之。
  - 引用：实现 9 处（`src/engine/game-actions/damage-triggers.ts`×3、`src/engine/general-meta.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-4.ts`×1、`checks/engine/_checks-spec-optional-6.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 酒诗（caozhi_jiushi）

- 界曹植（caozhi_jie） · `caozhi_jie_jiushi`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：①当你需要使用【酒】时，若你的武将牌正面朝上，你可以翻面，视为使用一张【酒】；②当你受到伤害后，若你的武将牌背面朝上且于受到此伤害时也背面朝上，你可以翻面并从牌堆中随机获得一张普通锦囊牌或延时锦囊牌。（修改后：②翻面后不再获得牌；③每当你翻面后，你从牌堆中随机获得一张普通锦囊牌或延时锦囊牌）
  - 引用：实现 6 处（`src/engine/game-actions/caomao-sp-skills.ts`×3、`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/game-actions/respond-tail.ts`×1）；AI 2 处（`src/engine/ai-forecast.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-caomao-sp.ts`×4、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 成章（caozhi_chengzhang）

- 界曹植（caozhi_jie） · `caozhi_jie_chengzhang`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若你本局游戏造成与受到的伤害值之和不小于7，你回复1点体力并摸一张牌，然后修改“酒诗”。
  - 引用：实现 1 处（`src/engine/turn-start-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界曹植）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 落英**（界曹植）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 落英**（界曹植）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 落英**（界曹植）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **时机 · 酒诗**（界曹植）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 酒诗**（界曹植）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **结算 · 酒诗**（界曹植）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 成章**（界曹植）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **回复 · 成章**（界曹植）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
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

### 界曹植（caozhi_jie）

- 定位：牌差 / 利用废牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：牌差/少弃牌、防御/团队保护
- 技能：落英（`caozhi_jie_luoying`）、酒诗（`caozhi_jie_jiushi`）、成章（`caozhi_jie_chengzhang`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caozhi_jie
```
