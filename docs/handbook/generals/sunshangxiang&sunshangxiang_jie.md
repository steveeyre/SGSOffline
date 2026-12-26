---
schema: 3
id: sunshangxiang
name: 孙尚香 / 界孙尚香
status: auto-draft
sourceHash: f5f7cc7e517876ad09de5932ab7b2eb0e7470efd68b2db65092cd55a995d2d44
---

# 孙尚香 / 界孙尚香（sunshangxiang）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：孙尚香（sunshangxiang）、界孙尚香（sunshangxiang_jie）
- 定位：回复
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`f5f7cc7e5178`
- 同族其他技能组（技能组不同，不合并）：[SP孙尚香（sunshangxiang_sp）](../generals/sunshangxiang_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「结姻、枭姬」上的文本/数值不同（涉及 界孙尚香、孙尚香）：哪些操作可共用、哪些必须按形态分开？
- [ ] **发动时机 · 结姻**：「结姻」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 结姻**：「结姻」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 枭姬**：「枭姬」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孙尚香（sunshangxiang） | 3 / female / wu | `classic2013`、`balance`、`balance_ext` | 回复 | 结姻、枭姬 | auto-draft |
| 界孙尚香（sunshangxiang_jie） | 3 / female / wu | `brawl` | 回复 | 结姻、枭姬 | auto-draft |

## 技能组与差异

### 结姻（sunshangxiang_jieyin）

- 界孙尚香（sunshangxiang_jie） · `sunshangxiang_jie_jieyin`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择一名男性角色，然后你弃置一张手牌或将一张装备牌置入其装备区。若如此做，你与其之中体力值较高的角色摸一张牌，体力值较低的角色回复1点体力。
  - 引用：实现 12 处（`src/engine/game-actions/skill-use.ts`×9、`src/modes/FightTheLandlord/landlord-draft.ts`×2、`src/modes/Roguelike/roguelike-campaigns.ts`×1）；AI 12 处（`src/engine/local-ai-play.ts`×8、`src/engine/local-ai.ts`×4）；检查 16 处（`checks/engine/_checks-skills-4.ts`×5、`checks/engine/_checks-phase-limit-95.ts`×4、`checks/modes/Roguelike/_selfplay-roguelike.ts`×4 等 5 个文件）；登记：否
- 孙尚香（sunshangxiang） · `sunshangxiang_jieyin`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可弃置两张手牌并选择一名已受伤的男性角色，你与其各回复1点体力。
  - 引用：实现 5 处（`src/engine/game-actions/skill-use.ts`×4、`src/modes/FightTheLandlord/landlord-draft.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×2）；检查 5 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 枭姬（sunshangxiang_xiaoji）

- 界孙尚香（sunshangxiang_jie） · `sunshangxiang_jie_xiaoji`（被动技（passive）；on_lose_equip）
  - 权威描述：当你失去装备区里的一张牌后，你可以摸两张牌。
  - 引用：实现 20 处（`src/engine/general-meta.ts`×7、`src/engine/game-actions/base.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×2 等 7 个文件）；AI 10 处（`src/engine/ai-synergy.ts`×6、`src/engine/ai-keep.ts`×2、`src/engine/local-ai.ts`×2）；检查 8 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_variant-text-data.ts`×2、`checks/modes/_checks-oddity.ts`×2 等 5 个文件）；登记：否
- 孙尚香（sunshangxiang） · `sunshangxiang_xiaoji`（被动技（passive）；on_lose_equip）
  - 权威描述：当你失去装备区里的一张牌时，你可摸两张牌。
  - 引用：实现 14 处（`src/engine/general-meta.ts`×7、`src/engine/game-actions/base.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 7 个文件）；AI 5 处（`src/engine/ai-synergy.ts`×3、`src/engine/ai-keep.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/modes/_checks-oddity.ts`×2、`checks/engine/_checks-core.ts`×1 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孙尚香、界孙尚香）：桃与回复优先保证自己/核心队友不进斩杀线，注意手牌上限与溢出。
- **时机 · 结姻**（孙尚香、界孙尚香）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 结姻**（孙尚香、界孙尚香）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 结姻**（孙尚香、界孙尚香）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **回复 · 结姻**（孙尚香、界孙尚香）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 枭姬**（孙尚香、界孙尚香）：触发时机 on_lose_equip：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 孙尚香（sunshangxiang）

- 定位：回复
- 体力/性别/势力：3 / female / wu
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：结姻（`sunshangxiang_jieyin`）、枭姬（`sunshangxiang_xiaoji`）

### 界孙尚香（sunshangxiang_jie）

- 定位：回复
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：界（基武将：孙尚香（sunshangxiang））
- 技能：结姻（`sunshangxiang_jie_jieyin`）、枭姬（`sunshangxiang_jie_xiaoji`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunshangxiang
```
