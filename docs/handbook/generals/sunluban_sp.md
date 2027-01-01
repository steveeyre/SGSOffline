---
schema: 3
id: sunluban_sp
name: SP孙鲁班
status: auto-draft
sourceHash: 0d427fb5a37e24363ccaba3b9ce146e664b093e39ab671dbe15d6fe10a56ef92
---

# SP孙鲁班（sunluban_sp）

## 形态详情

- 技能组：SP孙鲁班（sunluban_sp）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：11（变体（SP））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`0d427fb5a37e`
- 同族其他技能组（技能组不同，不合并）：[界孙鲁班（sunluban_jie）](../generals/sunluban_jie.md)

- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：党伐（`sunluban_sp_dangfa`）、长袖（`sunluban_sp_changxiu`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 党伐**：「党伐」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **使用时机 · 长袖**：「长袖」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **发动时机 · 长袖**：「长袖」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 党伐（sunluban_sp_dangfa）

- SP孙鲁班（sunluban_sp） · `sunluban_sp_dangfa`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每个回合限一次，任一阶段结束时，你可弃置任意名手牌数之和为X的角色的所有牌。回合结束时，本回合未受过伤且因此技能弃牌的角色摸两倍于其弃牌数张牌（X为存活角色数）。
  - 引用：实现 4 处（`src/engine/game-state.ts`×3、`src/engine/game-actions/sunluban-sp-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-sunluban-sp.ts`×2、`checks/engine/_checks-preselect-five.ts`×1）；登记：否
- 文本一致性：一致

### 长袖（sunluban_sp_changxiu）

- SP孙鲁班（sunluban_sp） · `sunluban_sp_changxiu`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可固定所有角色的X。
  - 引用：实现 1 处（`src/engine/game-actions/sunluban-sp-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-sunluban-sp.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP孙鲁班）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 党伐**（SP孙鲁班）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 党伐**（SP孙鲁班）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 党伐**（SP孙鲁班）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 长袖**（SP孙鲁班）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 长袖**（SP孙鲁班）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 长袖**（SP孙鲁班）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunluban_sp
```
