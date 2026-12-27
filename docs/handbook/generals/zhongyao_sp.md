---
schema: 3
id: zhongyao_sp
name: SP钟繇
status: auto-draft
sourceHash: 44275c56f07e826d7da6a4e7d127d49190f9b48932e6cd80d432e33cc0c4f4a8
---

# SP钟繇（zhongyao_sp）

## 形态详情

- 技能组：SP钟繇（zhongyao_sp）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：17（变体（SP）；无检查引用：佐定；无检查引用：挥毫）
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`44275c56f07e`
- 同族其他技能组（技能组不同，不合并）：[钟繇（zhongyao）](../generals/zhongyao.md)、[族钟繇（zhongyao_zu）](../generals/zhongyao_zu.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP钟繇（zhongyao_sp） | 3 / male / wei | `brawl` | 辅助 / 特殊辅助 | 活墨、佐定、挥毫 | auto-draft |

### SP钟繇（zhongyao_sp）

- 定位：辅助 / 特殊辅助
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：SP（基武将：钟繇（zhongyao））
- 技能：活墨（`zhongyao_sp_huomo`）、佐定（`zhongyao_sp_zuoding`）、挥毫（`zhongyao_sp_huihao`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：SP钟繇 的子流派是「特殊辅助」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **使用时机 · 活墨**：「活墨」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **转化优先级 · 活墨**：「活墨」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **代价取舍 · 佐定**：「佐定」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 佐定**：「佐定」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 活墨（zhongyao_sp_huomo）

- SP钟繇（zhongyao_sp） · `zhongyao_sp_huomo`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每回合限一次，你可将一张黑色牌置于牌堆顶，视为使用同花色的基本牌或仅存在黑色实体的普通锦囊牌，然后从牌堆底摸一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/zhongyao-sp-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-skills-28.ts`×6、`checks/engine/_checks-ai.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 佐定（zhongyao_sp_zuoding）

- SP钟繇（zhongyao_sp） · `zhongyao_sp_zuoding`（被动技（passive）；on_used_as_target）
  - 权威描述：当一名角色成为♠牌的目标后，你可以令其摸一张牌，并选择是否展示：若此牌为黑色则取消该目标；若此牌为红色则你弃置一张牌。
  - 引用：实现 2 处（`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/zhongyao-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 挥毫（zhongyao_sp_huihao）

- SP钟繇（zhongyao_sp） · `zhongyao_sp_huihao`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，发动“佐定”后，若你本局使用过所有基本牌和仅存在黑色实体的普通锦囊牌，重置“活墨”。
  - 引用：实现 1 处（`src/engine/game-actions/zhongyao-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP钟繇）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 活墨**（SP钟繇）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 活墨**（SP钟繇）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 活墨**（SP钟繇）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 活墨**（SP钟繇）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 佐定**（SP钟繇）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 佐定**（SP钟繇）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 佐定**（SP钟繇）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 挥毫**（SP钟繇）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 挥毫**（SP钟繇）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhongyao_sp
```
