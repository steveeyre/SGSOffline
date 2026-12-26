---
schema: 3
id: chenqun_sp
name: SP陈群
status: auto-draft
sourceHash: 1e0dfbfe10305a9843a53cb5bb0def55c62f4aecb72c60584adf58ab176baa15
---

# SP陈群（chenqun_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP陈群（chenqun_sp）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：14（变体（SP）；无检查引用：定品）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`1e0dfbfe1030`
- 同族其他技能组（技能组不同，不合并）：[界陈群（chenqun）](../generals/chenqun.md)、[族陈群（chenqun_zu）](../generals/chenqun_zu.md)、[势陈群（chenqun_shi）](../generals/chenqun_shi.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 定品**：「定品」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 定品**：「定品」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 法恩**：「法恩」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP陈群（chenqun_sp） | 3 / male / wei | `brawl` | 辅助 / 条件补牌 | 定品、法恩 | auto-draft |

## 技能组与差异

### 定品（chenqun_sp_dingpin）

- SP陈群（chenqun_sp） · `chenqun_sp_dingpin`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以弃置一张手牌（不能是本回合使用或弃置过的类型），令一名已受伤的角色进行一次判定，若结果为：黑色，该角色摸X张牌（X为其已损失的体力值），且本回合不能再对其发动此技能；红色，你翻面。
  - 引用：实现 3 处（`src/engine/game-actions/sunquan-zhi-skills.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：是
- 文本一致性：一致

### 法恩（chenqun_sp_faen）

- SP陈群（chenqun_sp） · `chenqun_sp_faen`（被动技（passive）；on_hp_changed）
  - 权威描述：当一名角色翻面或横置后，你可以令其摸一张牌。
  - 引用：实现 6 处（`src/engine/game-actions/sunquan-zhi-skills.ts`×3、`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_skill-confirm-policy.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP陈群）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **风险**（SP陈群）：3 血无防侧写：前期优先保命与留【闪】/防具，不要把自己当肉盾。
- **时机 · 定品**（SP陈群）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 定品**（SP陈群）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 定品**（SP陈群）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **结算 · 定品**（SP陈群）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 定品**（SP陈群）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 法恩**（SP陈群）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 法恩**（SP陈群）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **联动 · 法恩**（SP陈群）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP陈群（chenqun_sp）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 副标签：牌差/爆发式牌差、3血无防
- 技能：定品（`chenqun_sp_dingpin`）、法恩（`chenqun_sp_faen`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chenqun_sp
```
