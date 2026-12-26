---
schema: 3
id: zhuzhi_sp
name: SP朱治
status: auto-draft
sourceHash: c0bca9db30637ea3c99cbb79ea7c57c9ffa8e9fff2bcb7d1604854ac14852eef
---

# SP朱治（zhuzhi_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP朱治（zhuzhi_sp）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：11（变体（SP））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`c0bca9db3063`
- 同族其他技能组（技能组不同，不合并）：[界朱治（zhuzhi_jie）](../generals/zhuzhi_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 安国**：「安国」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 安国**：「安国」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **给牌目标 · 奉贽**：「奉贽」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **代价取舍 · 奉贽**：「奉贽」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP朱治（zhuzhi_sp） | 4 / male / wu | `brawl` | 控制 / 减少手牌 | 安国、奉贽 | auto-draft |

## 技能组与差异

### 安国（zhuzhi_sp_anguo）

- SP朱治（zhuzhi_sp） · `zhuzhi_sp_anguo`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择一名角色，令其获得其装备区的所有牌，然后若其攻击范围内的角色数小于获取之前的，你摸一张牌
  - 引用：实现 5 处（`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 5 个文件）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-active.ts`×3、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 奉贽（zhuzhi_sp_fengzhi）

- SP朱治（zhuzhi_sp） · `zhuzhi_sp_fengzhi`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：回合内每名角色限一次，当一名其他角色手牌数增加时，你选择一项：1.令其交给你一张牌；2.令其弃置两张牌
  - 引用：实现 6 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-brawl-hand.ts`×6、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP朱治）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 安国**（SP朱治）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 安国**（SP朱治）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 安国**（SP朱治）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 奉贽**（SP朱治）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **次数 · 奉贽**（SP朱治）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 奉贽**（SP朱治）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP朱治（zhuzhi_sp）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：安国（`zhuzhi_sp_anguo`）、奉贽（`zhuzhi_sp_fengzhi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhuzhi_sp
```
