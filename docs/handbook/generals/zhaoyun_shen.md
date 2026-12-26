---
schema: 3
id: zhaoyun_shen
name: 神赵云
status: auto-draft
sourceHash: 19476398f1c2d7aaf95c719dc5554a52c626dff0cd69d893f6667c7ddf8be5ca
---

# 神赵云（zhaoyun_shen）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：神赵云（zhaoyun_shen）
- 定位：回复
- 合并形态数：1
- 审校优先级：16（变体（神）；无检查引用：绝境；长文本技能：龙魂）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`19476398f1c2`
- 同族其他技能组（技能组不同，不合并）：[赵云-竞 / SP赵云（zhaoyun_jing）](../generals/zhaoyun_jing&zhaoyun_sp.md)、[赵云（zhaoyun）](../generals/zhaoyun.md)、[势赵云（zhaoyun_shi）](../generals/zhaoyun_shi.md)、[界赵云（zhaoyun_jie）](../generals/zhaoyun_jie.md)、[闪赵云（zhaoyun_shan）](../generals/zhaoyun_shan.md)、[谋赵云（zhaoyun_mou）](../generals/zhaoyun_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 绝境**：「绝境」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **代价取舍 · 龙魂**：「龙魂」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 神赵云（zhaoyun_shen） | 2 / male / shu | `brawl` | 回复 | 绝境、龙魂 | auto-draft |

## 技能组与差异

### 绝境（zhaoyun_shen_juejing）

- 神赵云（zhaoyun_shen） · `zhaoyun_shen_juejing`（锁定技（locked）；濒死时（on_dying））
  - 权威描述：锁定技，①你的手牌上限+2；②当你进入或脱离濒死状态时，你摸一张牌。
  - 引用：实现 2 处（`src/engine/game-actions/damage-triggers.ts`×1、`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 龙魂（zhaoyun_shen_longhun）

- 神赵云（zhaoyun_shen） · `zhaoyun_shen_longhun`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可以将一至两张花色相同的牌当对应牌使用或打出：♥当【桃】；♦当火【杀】；♣当【闪】；♠当【无懈可击】。若你以此法转化了两张：红色牌，此牌使用时回复值或伤害值+1；黑色牌，你弃置当前回合角色的一张牌。
  - 引用：实现 11 处（`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/game-actions/dodge-response.ts`×2、`src/engine/card-utils.ts`×1 等 9 个文件）；AI 12 处（`src/engine/ai-forecast.ts`×4、`src/engine/ai-respond-helpers.ts`×3、`src/engine/ai-damage.ts`×1 等 7 个文件）；检查 1 处（`checks/engine/_checks-zhugeliang-sp.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（神赵云）：桃与回复优先保证自己/核心队友不进斩杀线，注意手牌上限与溢出。
- **机制 · 绝境**（神赵云）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 绝境**（神赵云）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **时机 · 龙魂**（神赵云）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 龙魂**（神赵云）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 龙魂**（神赵云）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **回复 · 龙魂**（神赵云）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 神赵云（zhaoyun_shen）

- 定位：回复
- 体力/性别/势力：2 / male / shu
- 将池：`brawl`
- 变体关系：神（基武将：赵云（zhaoyun））
- 技能：绝境（`zhaoyun_shen_juejing`）、龙魂（`zhaoyun_shen_longhun`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhaoyun_shen
```
