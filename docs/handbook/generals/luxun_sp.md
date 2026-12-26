---
schema: 3
id: luxun_sp
name: SP陆逊
status: auto-draft
sourceHash: 9aedcf372d9bdf04b84debfb28c4e538cd9832d2c6b2402a261eb1383508c424
---

# SP陆逊（luxun_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP陆逊（luxun_sp）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：9（变体（SP））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`9aedcf372d9b`
- 同族其他技能组（技能组不同，不合并）：[界陆逊（luxun_jie）](../generals/luxun_jie.md)、[谋陆逊（luxun_mou）](../generals/luxun_mou.md)、[闪陆逊（luxun_shan）](../generals/luxun_shan.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 谄谀**：「谄谀」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 谄谀**：「谄谀」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **代价取舍 · 从风**：「从风」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 从风**：「从风」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP陆逊（luxun_sp） | 3 / male / wu | `brawl` | 控制 / 影响手牌 | 谄谀、从风 | auto-draft |

## 技能组与差异

### 谄谀（luxun_sp_chanju）

- SP陆逊（luxun_sp） · `luxun_sp_chanju`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令一名其他角色摸其体力值张牌并用各自点数最小的手牌拼点，然后双方展示手牌：赢的角色可交换双方一种颜色或类别的所有手牌。
  - 引用：实现 7 处（`src/engine/game-actions/xunyu-zu-luxun-skills.ts`×7）；AI 7 处（`src/engine/local-ai-play-tail.ts`×5、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-xunyu-zu-luxun.ts`×6、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-spec-optional-50.ts`×1 等 4 个文件）；登记：是
- 文本一致性：一致

### 从风（luxun_sp_congfeng）

- SP陆逊（luxun_sp） · `luxun_sp_congfeng`（被动技（passive）；on_used_as_target）
  - 权威描述：转换技，当你使用牌指定或成为牌的目标后，你可以①与使用者各摸一张牌；②弃置使用者两张牌。
  - 引用：实现 8 处（`src/engine/game-actions/xunyu-zu-luxun-skills.ts`×6、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/conversion-skill.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-xunyu-zu-luxun.ts`×5、`checks/engine/_checks-spec-optional-20.ts`×2、`checks/engine/_skill-confirm-policy.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP陆逊）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 谄谀**（SP陆逊）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 谄谀**（SP陆逊）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 谄谀**（SP陆逊）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 从风**（SP陆逊）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 从风**（SP陆逊）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP陆逊（luxun_sp）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：谄谀（`luxun_sp_chanju`）、从风（`luxun_sp_congfeng`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luxun_sp
```
