---
schema: 3
id: zhangjiao_shan
name: 闪张角
status: auto-draft
sourceHash: 7a73e0cf6443cdddd9af7608025db8e6be003f384576358bd979941f9f64d869
---

# 闪张角（zhangjiao_shan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：闪张角（zhangjiao_shan）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：18（变体（闪）；无检查引用：相濡；无检查引用：悟道；无检查引用：惊雷）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`7a73e0cf6443`
- 同族其他技能组（技能组不同，不合并）：[张角 / 界张角（zhangjiao）](../generals/zhangjiao&zhangjiao_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 相濡**：「相濡」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **卖血安全线 · 相濡**：「相濡」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 惊雷**：「惊雷」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 闪张角（zhangjiao_shan） | 3 / male / qun | `brawl` | 防御 / 团队保护 | 相濡、悟道、惊雷 | auto-draft |

## 技能组与差异

### 相濡（zhangjiao_shan_xiangru）

- 闪张角（zhangjiao_shan） · `zhangjiao_shan_xiangru`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当一名已受伤其他角色/你受到致命伤害时，你/已受伤其他角色可以交给伤害来源一张牌防止此伤害，然后本回合发动此技能改为弃置两张。
  - 引用：实现 1 处（`src/engine/game-actions/zhangjiao-shan-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 悟道（zhangjiao_shan_wudao）

- 闪张角（zhangjiao_shan） · `zhangjiao_shan_wudao`（awakened；濒死时（on_dying））
  - 权威描述：觉醒技，当一名角色进入濒死状态时，若你没有手牌，你加1点体力上限并回复1点体力，获得“惊雷”并修改“相濡”。
  - 引用：实现 1 处（`src/engine/game-actions/zhangjiao-shan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 惊雷（zhangjiao_shan_jinglei）

- 闪张角（zhangjiao_shan） · `zhangjiao_shan_jinglei`（主动技（active）；回合开始时（on_turn_start））
  - 权威描述：准备阶段或当有角色死亡后，你可以选择一名角色，然后你令任意名手牌数之和小于其的角色各对其造成1点雷电伤害。
  - 引用：实现 2 处（`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/zhangjiao-shan-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪张角）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **风险**（闪张角）：卖血标签：确认这一下不会直接进入对手斩杀线；有桃/救兵时再考虑吃伤害换收益。
- **时机 · 相濡**（闪张角）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 相濡**（闪张角）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **边界 · 相濡**（闪张角）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 悟道**（闪张角）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **回复 · 悟道**（闪张角）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 惊雷**（闪张角）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 闪张角（zhangjiao_shan）

- 定位：防御 / 团队保护
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：闪（基武将：张角（zhangjiao））
- 副标签：卖血
- 技能：相濡（`zhangjiao_shan_xiangru`）、悟道（`zhangjiao_shan_wudao`）、惊雷（`zhangjiao_shan_jinglei`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangjiao_shan
```
