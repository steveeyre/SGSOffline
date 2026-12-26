---
schema: 3
id: zhaoyun_shi
name: 势赵云
status: auto-draft
sourceHash: a8a044e32586290e97cc8b3fca69dcfa09d518d4420275b906346f20e0a7cffd
---

# 势赵云（zhaoyun_shi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：势赵云（zhaoyun_shi）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：12（变体（势）；无检查引用：武翊）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`a8a044e32586`
- 同族其他技能组（技能组不同，不合并）：[赵云-竞 / SP赵云（zhaoyun_jing）](../generals/zhaoyun_jing&zhaoyun_sp.md)、[赵云（zhaoyun）](../generals/zhaoyun.md)、[界赵云（zhaoyun_jie）](../generals/zhaoyun_jie.md)、[神赵云（zhaoyun_shen）](../generals/zhaoyun_shen.md)、[闪赵云（zhaoyun_shan）](../generals/zhaoyun_shan.md)、[谋赵云（zhaoyun_mou）](../generals/zhaoyun_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 振翼**：「振翼」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 振翼**：「振翼」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 势赵云（zhaoyun_shi） | 4 / male / shu | `brawl` | 菜刀 / 多刀 | 武翊、振翼 | auto-draft |

## 技能组与差异

### 武翊（zhaoyun_shi_wuyi）

- 势赵云（zhaoyun_shi） · `zhaoyun_shi_wuyi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：若你从手牌中使用或者打出过的基本牌牌名数大于等于：【1】你拥有技能“龙胆”；【2】你使用基本牌无次数限制；【3】你拥有技能“龙魂”；【4】你的手牌数始终为4。
  - 引用：实现 3 处（`src/engine/game-actions/card-use.ts`×1、`src/engine/game-actions/respond.ts`×1、`src/engine/game-actions/zhugeliang-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 振翼（zhaoyun_shi_zhenyi）

- 势赵云（zhaoyun_shi） · `zhaoyun_shi_zhenyi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置一张牌，从牌堆或弃牌堆获取一张与你本局已从手牌使用或打出过的牌牌名不同的基本牌或普通锦囊牌。
  - 引用：实现 5 处（`src/engine/game-actions/zhugeliang-sp-skills.ts`×4、`src/engine/skill-state.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-zhugeliang-sp.ts`×5）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（势赵云）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 武翊**（势赵云）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 振翼**（势赵云）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 振翼**（势赵云）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 振翼**（势赵云）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 势赵云（zhaoyun_shi）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：势（基武将：赵云（zhaoyun））
- 技能：武翊（`zhaoyun_shi_wuyi`）、振翼（`zhaoyun_shi_zhenyi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhaoyun_shi
```
