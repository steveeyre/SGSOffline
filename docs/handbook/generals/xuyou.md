---
schema: 3
id: xuyou
name: 许攸
status: auto-draft
sourceHash: e1467b4d42002ce42f7412878776feb405fcb3aba0f00658c572b0b01aced736
guideCovers: ["发动时机·成略","代价取舍·成略","判定与控顶·恃才","补牌分配·恃才"]
---

# 许攸（xuyou）

## 形态详情

- 技能组：许攸（xuyou）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：11（无检查引用：寸目）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`e1467b4d4200`
- 同族其他技能组（技能组不同，不合并）：[SP许攸（xuyou_sp）](../generals/xuyou_sp.md)、[谋许攸（xuyou_mou）](../generals/xuyou_mou.md)

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：成略（`xuyou_chenglue`）、恃才（`xuyou_shicai`）、寸目（`xuyou_cunmu`）
- 审校状态：auto-draft

## 技能组与差异

### 成略（xuyou_chenglue）

- 许攸（xuyou） · `xuyou_chenglue`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：转换技，出牌阶段限一次。阳：你可以摸一张牌，然后弃置两张手牌；阴：你可以摸两张牌，然后弃置一张手牌。若如此做，直到回合结束，你使用与弃置牌相同花色的牌无距离和次数限制。
  - 引用：实现 10 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/activation-preselect.ts`×2、`src/engine/conversion-skill.ts`×1 等 6 个文件）；AI 5 处（`src/engine/ai-play-skill-offers.ts`×4、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-spec-limit-1.ts`×5、`checks/repo/_selectors-check.ts`×2）；登记：否
- 文本一致性：一致

### 恃才（xuyou_shicai）

- 许攸（xuyou） · `xuyou_shicai`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用一张牌结算结束后，若此牌与你本回合使用过的牌类型均不同，你可以将此牌置于牌堆顶，然后摸一张牌。
  - 引用：实现 4 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-spec-optional-11.ts`×2、`checks/engine/_checks-skills-3.ts`×1、`checks/modes/HappyPair/_checks-pair.ts`×1 等 5 个文件）；登记：否
- 文本一致性：一致

### 寸目（xuyou_cunmu）

- 许攸（xuyou） · `xuyou_cunmu`（锁定技（locked）；摸牌阶段（on_draw_cards））
  - 权威描述：锁定技，当你摸牌时，改为从牌堆底摸牌。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/xuyou-skills.ts`×1、`src/engine/turn-phase-flow.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀许攸玩法攻略（九游 / 小米游戏中心 / 哔哩哔哩 / 三国杀移动版）](https://www.9game.cn/news/7063625.html)

### 成略

- **定位**：3血过牌/控制/爆发；【恃才】每回合每类型（基本、锦囊、装备）首次使用结算后可把此牌放牌堆顶再摸1；【成略】转换技摸牌并弃牌，使本回合与弃置牌同花色的牌无距离和次数限制；【寸目】摸牌改从牌堆底摸（自己恃才放顶的牌自己摸不到）。（来源：[1]）
- 成略时机：出牌阶段限一次，阳摸1弃2、阴摸2弃1，然后本回合与弃置牌相同花色的牌无距离和次数限制；通常先用恃才过牌，再发动成略；若手里杀花色多，先成略弃对应花色再出杀，别先出杀浪费次数；若没有基本牌可触发恃才，可先成略再用基本牌/杀。（来源：[1]）
- **代价取舍**：成略弃牌优先弃多余或输出花色的废牌，保留闪、桃、无懈等防御；弃牌花色决定buff覆盖，尽量弃与手中主要输出（杀、顺手牵羊、兵粮寸断等）同花色的牌；不要弃到空城或无防御；阳/阴按需要选择（想多摸选阴，想处理废牌选阳）。（来源：[1]）
- 留牌与生存：3血脆皮，留闪、桃、无懈，优先留红桃闪/红桃无懈用于恃才控顶；回合外使用闪/无懈也能触发恃才摸1，所以留牌时闪的价值不低于桃；保持手牌厚度，别用成略把防御弃光。（来源：[1]）

### 恃才

- 恃才牌序：每回合每类牌首次结算后才触发；优先用装备→锦囊→基本（桃/酒）触发恃才，最后再出杀；装备不要急着全挂，可留到最后用不上的装备触发恃才换牌；别在成略前把装备/锦囊用光，先恃才再过牌。（来源：[1]）
- 恃才控顶：用过的牌放牌堆顶再摸1（寸目摸底，放顶的牌留给下家或判定），可控制下家摸牌与判定结果；给敌人控废牌/装备，给队友留好牌；被乐/兵时可用红桃闪或红桃无懈触发恃才控顶，让判定牌变红桃提高天过概率。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（许攸）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 成略**（许攸）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 成略**（许攸）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 成略**（许攸）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 成略**（许攸）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 成略**（许攸）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 恃才**（许攸）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **机制 · 寸目**（许攸）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuyou
```
