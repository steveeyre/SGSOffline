---
schema: 3
id: jianyong
name: 界简雍
status: auto-draft
sourceHash: a7d2e5c0127ea1454a406507bbf62282b4fd23169430225cfca3d0dee36877eb
---

# 界简雍（jianyong）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界简雍（jianyong）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：12（变体（界）；无检查引用：纵适）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`a7d2e5c0127e`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 巧说**：「巧说」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **发动时机 · 纵适**：「纵适」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界简雍（jianyong） | 3 / male / shu | `brawl` | 控制 / 影响手牌 | 巧说、纵适 | auto-draft |

## 技能组与差异

### 巧说（jianyong_qiaoshuo）

- 界简雍（jianyong） · `jianyong_qiaoshuo`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以与一名其他角色拼点，若你赢，则你本回合使用下一张基本牌或普通锦囊牌时可以为此牌增加或减少一个目标，否则你本回合不能使用锦囊牌且此技能本回合失效。
  - 引用：实现 9 处（`src/engine/game-actions/card-play-tail.ts`×4、`src/engine/game-actions/card-play-tricks.ts`×1、`src/engine/game-actions/pindian.ts`×1 等 6 个文件）；AI 6 处（`src/engine/local-ai-play-tail.ts`×5、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-1b.ts`×2、`checks/engine/_legal-check.ts`×2、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 纵适（jianyong_zongshi）

- 界简雍（jianyong） · `jianyong_zongshi`（被动技（passive）；出牌阶段（主动）（active））
  - 权威描述：当你拼点结束后，若你赢，则你可以获得两张拼点牌中点数较小的一张，否则你可以收回你拼点的牌。
  - 引用：实现 1 处（`src/engine/game-actions/pindian.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界简雍）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 巧说**（界简雍）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **时机 · 纵适**（界简雍）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **留牌 · 纵适**（界简雍）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界简雍（jianyong）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：牌差/破坏手牌
- 技能：巧说（`jianyong_qiaoshuo`）、纵适（`jianyong_zongshi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=jianyong
```
