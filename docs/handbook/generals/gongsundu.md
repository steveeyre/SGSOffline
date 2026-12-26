---
schema: 3
id: gongsundu
name: 公孙度
status: auto-draft
sourceHash: aaaf5b8a1d84963be7ff259476d85e750be625313b9bdf1cf0dc8f8c5402830c
---

# 公孙度（gongsundu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：公孙度（gongsundu）
- 定位：控制 / 伤害节奏
- 合并形态数：1
- 审校优先级：4
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`aaaf5b8a1d84`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 震泽**：「震泽」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 安辽**：「安辽」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 公孙度（gongsundu） | 4 / male / qun | `brawl` | 控制 / 伤害节奏 | 震泽、安辽 | auto-draft |

## 技能组与差异

### 震泽（gongsundu_zhenze）

- 公孙度（gongsundu） · `gongsundu_zhenze`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：弃牌阶段开始时，你可以选择一项：1.令所有手牌数和体力值的大小关系与你不同的角色失去1点体力；2.令所有手牌数和体力值的大小关系与你相同的角色回复1点体力。
  - 引用：实现 3 处（`src/engine/turn-discard-phase.ts`×3）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

### 安辽（gongsundu_anliao）

- 公孙度（gongsundu） · `gongsundu_anliao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限X次（X为己方角色数），你可以重铸一名角色的一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/brawl-active-new-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（公孙度）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 震泽**（公孙度）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 震泽**（公孙度）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **回复 · 震泽**（公孙度）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 安辽**（公孙度）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 公孙度（gongsundu）

- 定位：控制 / 伤害节奏
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：震泽（`gongsundu_zhenze`）、安辽（`gongsundu_anliao`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=gongsundu
```
