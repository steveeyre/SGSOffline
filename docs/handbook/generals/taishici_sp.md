---
schema: 3
id: taishici_sp
name: SP太史慈
status: auto-draft
sourceHash: 04c93e9b8d8dcd72d210715ae82941230e6b8fbe23d7bafd23de2f3dfde9118a
---

# SP太史慈（taishici_sp）

## 形态详情

- 技能组：SP太史慈（taishici_sp）
- 定位：菜刀 / 加伤
- 合并形态数：1
- 审校优先级：11（变体（SP）；长文本技能：振锋）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`04c93e9b8d8d`
- 同族其他技能组（技能组不同，不合并）：[界太史慈（taishici_jie）](../generals/taishici_jie.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP太史慈（taishici_sp） | 4 / male / wu | `brawl` | 菜刀 / 加伤 | 振锋、饮战 | auto-draft |

### SP太史慈（taishici_sp）

- 定位：菜刀 / 加伤
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：振锋（`taishici_sp_zhenfeng`）、饮战（`taishici_sp_yinzhan`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 振锋**：「振锋」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 振锋**：「振锋」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **发动时机 · 饮战**：「饮战」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 振锋（taishici_sp_zhenfeng）

- SP太史慈（taishici_sp） · `taishici_sp_zhenfeng`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你使用杀指定目标时，若其手牌数≥你，你可以获得其一张手牌或弃置其区域内的一张牌；若其手牌数≤你，此杀伤害+1。此杀结算完成后，若你与其的手牌数之差为：0，你对一名其他角色造成1点伤害；1，你失去1点体力并摸1张牌，此杀不计入次数；2，你摸两张牌；3及以上，你回复1点体力。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/taishici-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-card.ts`×3、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 饮战（taishici_sp_yinzhan）

- SP太史慈（taishici_sp） · `taishici_sp_yinzhan`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以将一张手牌当酒使用。若如此做，此阶段你使用的下一张杀伤害-1，下下张杀伤害+1
  - 引用：实现 1 处（`src/engine/game-actions/taishici-sp-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-active.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP太史慈）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 振锋**（SP太史慈）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 振锋**（SP太史慈）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 振锋**（SP太史慈）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **回复 · 振锋**（SP太史慈）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 饮战**（SP太史慈）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 饮战**（SP太史慈）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=taishici_sp
```
