---
schema: 3
id: liuxie
name: 刘协
status: auto-draft
sourceHash: 811d11e4d626e73c5f46fffa43aae3dc3dad6c77fc5505168f4ef95841026fb2
---

# 刘协（liuxie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：刘协（liuxie）
- 定位：辅助 / 主动补牌
- 合并形态数：1
- 审校优先级：12（主公技模式差异）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`811d11e4d626`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 天命**：「天命」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 天命**：「天命」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **给牌目标 · 密诏**：「密诏」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **转化优先级 · 密诏**：「密诏」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 刘协（liuxie） | 3 / male / qun | `brawl` | 辅助 / 主动补牌 | 天命、密诏、坠庭 | auto-draft |

## 技能组与差异

### 天命（liuxie_tianming）

- 刘协（liuxie） · `liuxie_tianming`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为【杀】的目标后，你可以弃置两张牌（不足则全弃）并摸两张牌。然后全场体力值唯一最多的其他角色也可以如此做。
  - 引用：实现 10 处（`src/engine/game-actions/card-play.ts`×4、`src/engine/game-actions/responses/support.ts`×4、`src/engine/activation-preselect.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_checks-spec-optional-29.ts`×2、`checks/engine/_checks-skills-2.ts`×1）；登记：否
- 文本一致性：一致

### 密诏（liuxie_mizhao）

- 刘协（liuxie） · `liuxie_mizhao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以将所有手牌（至少一张）交给一名其他角色，令其与你选择的另一名其他角色拼点。赢的角色视为对没赢的角色使用一张普通【杀】。
  - 引用：实现 7 处（`src/engine/game-actions/skill-resolve.ts`×5、`src/engine/game-actions/pindian.ts`×1、`src/engine/general-meta.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai.ts`×1、`checks/engine/_checks-skills-2.ts`×1 等 5 个文件）；登记：是
- 文本一致性：一致

### 坠庭（liuxie_zhuiting）

- 刘协（liuxie） · `liuxie_zhuiting`（被动技（passive）；on_used_as_target；主公技）
  - 权威描述：主公技，在一张锦囊牌对你生效前，其他群势力角色可将一张与之颜色相同的手牌当【无懈可击】使用。
  - 引用：实现 2 处（`src/engine/card-utils.ts`×1、`src/engine/game-actions/lord-more-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-shixie.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（刘协）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 天命**（刘协）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 天命**（刘协）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 密诏**（刘协）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 密诏**（刘协）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 密诏**（刘协）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 坠庭**（刘协）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **模式 · 坠庭**（刘协）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 刘协（liuxie）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 副标签：额外摸牌
- 技能：天命（`liuxie_tianming`）、密诏（`liuxie_mizhao`）、坠庭（`liuxie_zhuiting`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liuxie
```
