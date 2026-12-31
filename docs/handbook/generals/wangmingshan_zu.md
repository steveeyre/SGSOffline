---
schema: 3
id: wangmingshan_zu
name: 族王明山
status: auto-draft
sourceHash: c46acf1ee30e0935e32adc130edaef1a93ab8282c0cb0d22add5a11351d18edf
guideCovers: ["运行逻辑·中流","使用时机·弹雀","转化优先级·剩墨","发动时机·剩墨","转化优先级·中流"]
---

# 族王明山（wangmingshan_zu）

## 形态详情

- 技能组：族王明山（wangmingshan_zu）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：25（变体（族）；长文本技能：剩墨；零实现引用：中流）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`c46acf1ee30e`

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 技能：弹雀（`wangmingshan_zu_dianque`）、剩墨（`wangmingshan_zu_shengmo`）、中流（`wangmingshan_zu_zhongliu`）
- 审校状态：auto-draft

## 技能组与差异

### 弹雀（wangmingshan_zu_dianque）

- 族王明山（wangmingshan_zu） · `wangmingshan_zu_dianque`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：①当你使用一张牌后，记录其点数。②每回合限一次，当你使用一张牌后，若一名角色的手牌数或体力值恰好等于该牌点数和已记录点数的差值，你可以对其造成一点伤害。
  - 引用：实现 1 处（`src/engine/game-actions/wang-yang-zu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 剩墨（wangmingshan_zu_shengmo）

- 族王明山（wangmingshan_zu） · `wangmingshan_zu_shengmo`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每轮限一次，你于出牌阶段内的任意空闲时点，或需要使用基本牌时，可以获得本回合弃牌堆中的一张牌（不能是以此法选择过的点数）。若此牌点数在弃牌堆中的所有牌中不为最大或最小，你视为使用一张未以此法使用过的基本牌。
  - 引用：实现 5 处（`src/engine/ai-respond/peach-save.ts`×2、`src/engine/game-actions/respond-confirm.ts`×1、`src/engine/game-actions/shengmo-utils.ts`×1 等 4 个文件）；AI 4 处（`src/engine/ai-play-skill-offers.ts`×3、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-active.ts`×1、`checks/engine/_checks-brawl-defs.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 中流（wangmingshan_zu_zhongliu）

- 族王明山（wangmingshan_zu） · `wangmingshan_zu_zhongliu`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你使用牌时，若此牌不为同族角色的手牌，你武将牌上的技能视为未发动过。
  - 引用：实现 0 处（无）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【清议】苦研点数的弹鸟仙人——族王明山武将解析（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&ordertype=1&tid=2124863)
- [2] [4800字手把手的族王明山全面讲解和栓点指南（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?action=printable&mobile=no&mod=viewthread&tid=2274785)
- [3] [0407OL正式服爆料新武将王明山制图速递（站点：哔哩哔哩）](https://www.bilibili.com/read/cv33638577/?opus_fallback=1)

### 弹雀

- **使用时机**：①使用一张牌后记录其点数；②每回合限一次，使用一张牌后，若一名角色手牌数或体力值恰好等于该牌点数与已记录点数的差值，可对其造成1点伤害。判定在牌结算完成后，用牌改变对手手牌或血量时要按结算后的状态算差值。（来源：[1]）
- 弹雀按体力值或手牌数等于点数差值判定；出杀触发弹雀时，对手出闪或不出闪会改变手牌数与血量，先算结算后的状态再选点数合适的杀。（来源：[2]）
- 剩墨一局可白嫖多种基本牌，用完后约等于三血白板；中流主要配合剩墨重置弹雀次数，靠剩墨印卡渠道刷新，其余时间技能收益有限。（来源：[3]）

### 剩墨

- **转化优先级**：捡牌后若无法印卡（断剩墨），整轮剩墨失效；基本牌每种只能印一次，回合内约有印杀、桃、酒三次机会；剩墨印卡会掐断弹雀点数记录，想弹雀先打伤害牌，再用剩墨刷新。（来源：[1]）
- 剩墨只能捡本回合进入弃牌堆的牌，点数不能是弃牌堆最大或最小；用过的点数不能重复选，想保回合外防御不要先手断剩墨。（来源：[2]）

### 中流

- **运行逻辑**：宗族技锁定技，当你使用牌时，若此牌不为同族角色的手牌，你武将牌上技能视为未发动过；剩墨印出的牌属于非手牌渠道使用，可触发中流把弹雀视为未发动过，配合单回合多次弹雀。（来源：[1]）
- **转化优先级**：靠剩墨印卡、八卦判闪、木马里的牌等非手牌渠道使用，触发中流重置弹雀；回合外出闪、桃、无懈也能记录点数触发弹雀，留意出回合最后一张牌的点数配合回合外手牌。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族王明山）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 弹雀**（族王明山）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 弹雀**（族王明山）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 弹雀**（族王明山）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 剩墨**（族王明山）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 剩墨**（族王明山）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 剩墨**（族王明山）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 剩墨**（族王明山）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **机制 · 中流**（族王明山）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 中流**（族王明山）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangmingshan_zu
```
