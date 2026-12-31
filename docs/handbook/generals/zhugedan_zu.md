---
schema: 3
id: zhugedan_zu
name: 族诸葛诞
status: auto-draft
sourceHash: 9069f410ba8fb20b5d7144ba44a4fdfaad3cc4df08ffacd2d7661cfdf243bbf4
guideCovers: ["卖血安全线·矫节","给牌目标·抚驭","卖血安全线·抚驭","使用时机·纷势"]
---

# 族诸葛诞（zhugedan_zu）

## 形态详情

- 技能组：族诸葛诞（zhugedan_zu）
- 定位：牌差 / 偷牌
- 合并形态数：1
- 审校优先级：13（变体（族））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`9069f410ba8f`
- 同族其他技能组（技能组不同，不合并）：[闪诸葛诞（zhugedan_shan）](../generals/zhugedan_shan.md)、[诸葛诞（zhugedan）](../generals/zhugedan.md)

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：族（基武将：诸葛诞（zhugedan））
- 技能：矫节（`zhugedan_zu_jiaojie`）、抚驭（`zhugedan_zu_fuyu`）、纷势（`zhuge_zu_fenshi`）
- 审校状态：auto-draft

## 技能组与差异

### 矫节（zhugedan_zu_jiaojie）

- 族诸葛诞（zhugedan_zu） · `zhugedan_zu_jiaojie`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：魏势力技，当你使用牌后，你可以获得其他角色各一张牌。每有一张获得牌与本回合被使用的首张牌类型不同，你便失去1点体力或变更势力至吴。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/zu-zhuge-misc-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-brawl-phase.ts`×4、`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-zhuge-zu.ts`×1）；登记：否
- 文本一致性：一致

### 抚驭（zhugedan_zu_fuyu）

- 族诸葛诞（zhugedan_zu） · `zhugedan_zu_fuyu`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：吴势力技，每回合限一次，当你造成或受到伤害后，你可以交给一名角色一张牌，获得其X张牌（X为你已损失体力值）。若你与其获得牌类型均相同，你回复1点体力或令其摸一张牌。
  - 引用：实现 4 处（`src/engine/game-actions/zu-zhuge-misc-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-state.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-brawl-hand.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 纷势（zhuge_zu_fenshi）

- 族诸葛诞（zhugedan_zu） · `zhuge_zu_fenshi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每回合限一次，若有同族角色手牌数等于势力数，你的锦囊牌可额外结算一次。
  - 引用：实现 1 处（`src/engine/game-actions/fenshi-predicates.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-defs.ts`×3）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 3 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [新武将评测：族诸葛诞攻略（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?authorid=2081196&mod=viewthread&tid=2358582)
- [2] [族诸葛诞体验：小半个威董卓（站点：三国杀官方社区）](https://club.sanguosha.com/thread-2368544-1-1.html)
- [3] [族诸葛诞武将体验分析（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mobile=no&mod=viewthread&tid=2439009)

### 矫节

- **卖血安全线**：多目标得牌先收齐再统一结算一次类型差，只扣1点体力或转吴；回合内没有次数限制，但一般用两张牌就触发扣血，适当留桃保血线，没血可扣时转吴且无法再回魏。（来源：[1]）
- 矫节回合首张牌是后续扣血判定关键，优先选基本牌/锦囊牌；尽量刷南蛮万箭这类多目标牌，即使扣一点体力也能创造超过一张牌的收益。（来源：[2]）

### 抚驭

- **给牌目标**：给一张牌可给使用牌的对手或其他角色，再回收其X张牌；血量越低回收越多，交牌优先给低价值冗余牌，自己留足防御。（来源：[1]）
- **卖血安全线**：每回合限一次、回合内外均可发动；抚驭是唯一防御技能，残血时先算清回收牌数再交牌，别为多拿牌把防御牌交光。（来源：[1]）
- 抚驭血量越低X越大，造成或受到伤害后给一张牌再回收X张牌；类型相同可回血或令其摸一张。（来源：[2]）
- 抚驭吴势力只能每回合用一次，但不限回合内外；受伤或造成伤害后给牌拿对面牌，拿多少看掉了几点血，血线紧张时谨慎交牌。（来源：[3]）

### 纷势

- **使用时机**：留意场上同族（诸葛）角色手牌数与势力数，满足条件时关键锦囊（顺拆、铁锁、南蛮）可额外结算一次，优先留到满足条件再用。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族诸葛诞）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 矫节**（族诸葛诞）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 矫节**（族诸葛诞）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **时机 · 抚驭**（族诸葛诞）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 抚驭**（族诸葛诞）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **回复 · 抚驭**（族诸葛诞）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 纷势**（族诸葛诞）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 纷势**（族诸葛诞）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **复用 · 纷势**（族诸葛诞）：与 族诸葛果、族诸葛瞻 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugedan_zu
```
