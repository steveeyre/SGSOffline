---
schema: 3
id: liru
name: 界李儒
status: auto-draft
sourceHash: 93503f76e6db4c5bec0fbbc6ef5c8580e2340e906bef6013c704d285ca9b3388
guideCovers: ["给牌目标·灭计","判定与控顶·灭计","卖血安全线·焚城","使用时机·焚城"]
---

# 界李儒（liru）

## 形态详情

- 技能组：界李儒（liru）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：15（变体（界）；长文本技能：灭计）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`93503f76e6db`

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：绝策（`liru_juece`）、灭计（`liru_mieji`）、焚城（`liru_fencheng`）
- 审校状态：auto-draft

## 技能组与差异

### 绝策（liru_juece）

- 界李儒（liru） · `liru_juece`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以对一名本回合失去过牌的其他角色造成1点伤害。
  - 引用：实现 3 处（`src/engine/turn-end-phase.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_checks-brawl-offense-53.ts`×1、`checks/engine/_checks-spec-optional-13.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 灭计（liru_mieji）

- 界李儒（liru） · `liru_mieji`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以将一张黑色锦囊牌置于牌堆顶并选择一名有牌的其他角色，然后你令其选择一项：1.交给你一张锦囊牌（没有锦囊牌不可选择此项）；2.依次弃置两张非锦囊牌（没有非锦囊牌不可选择此项；不足则只需弃置一张）。
  - 引用：实现 10 处（`src/engine/game-actions/skill-use.ts`×5、`src/engine/game-actions/options.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×2 等 4 个文件）；AI 7 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-skill-option.ts`×1 等 4 个文件）；检查 8 处（`checks/engine/_checks-brawl-offense-53.ts`×4、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 焚城（liru_fencheng）

- 界李儒（liru） · `liru_fencheng`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可以令所有其他角色依次选择一项：1.弃置至少X张牌（X为上一名此技能的目标因此弃置的牌数+1）；2.受到2点火焰伤害。
  - 引用：实现 8 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/general-meta.ts`×2、`src/engine/game-actions/options.ts`×1 等 4 个文件）；AI 7 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-zero-assert.ts`×4、`checks/engine/_checks-brawl-offense-53.ts`×3、`checks/engine/_checks-spec-optional-50.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界李儒攻略：灭计控顶与焚城收割（站点：三国杀移动版官网）](https://www.sanguosha.cn/index.php/hero-detail-383.html)
- [2] [界李儒现状：灭计拿锦囊与焚城全场压血（站点：网易订阅）](https://www.163.com/dy/article/KT08AV3V0546I6UX.html)

### 绝策

- 绝策配合：结束阶段对本回合失去过牌（出闪、被拆、用无懈）的角色补 1 点伤害；被灭计拆掉牌的目标优先成为绝策对象。（来源：[1]）

### 灭计

- 灭计给牌目标：优先挂有锦囊、手牌多的敌人；目标没有锦囊牌只能选第二项弃两张非锦囊，手里只有一张非锦囊时可选第二项只弃一张。（来源：[1]）
- 灭计控顶：黑色锦囊置于牌堆顶，可控下家的判定牌或下一手牌；需要改判时把要顶的牌留在牌堆顶，不必硬拆敌人手牌。（来源：[1]）
- 灭计从敌方手里拿锦囊牌的平均质量高于拆非锦囊；优先把有锦囊的敌人作为目标，锦囊牌到手后留作下一轮控顶或输出。（来源：[2]）
- 灭计的控顶能影响下家判定与手牌，配合乐不思蜀、闪电等判定局时，优先把有利牌压到牌堆顶。（来源：[2]）

### 焚城

- 焚城是限定技，出牌阶段整局一次；开局不要交，等多人残血、敌方手牌被拆空时再开，让后续角色被迫吃 2 点火焰伤害。（来源：[1]）
- 焚城安全线：自己手牌不足、血线低时不开；场上队友多、会被连锁弃牌压残时注意选择起点，避免己方被连续压血。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界李儒）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 绝策**（界李儒）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 灭计**（界李儒）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 灭计**（界李儒）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 灭计**（界李儒）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 灭计**（界李儒）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 焚城**（界李儒）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 焚城**（界李儒）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 焚城**（界李儒）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **代价 · 焚城**（界李儒）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liru
```
