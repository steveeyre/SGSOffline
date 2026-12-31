---
schema: 3
id: zhugezhan_zu
name: 族诸葛瞻
status: auto-draft
sourceHash: cfae57573b12b30d75c013e349d34752ffc5b630772e6e3cedf9417162e78c66
guideCovers: ["使用时机·承望","使用时机·纷势"]
---

# 族诸葛瞻（zhugezhan_zu）

## 形态详情

- 技能组：族诸葛瞻（zhugezhan_zu）
- 定位：牌差 / 利用废牌
- 合并形态数：1
- 审校优先级：13（变体（族）；长文本技能：承望）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`cfae57573b12`
- 同族其他技能组（技能组不同，不合并）：[诸葛瞻（zhugezhan）](../generals/zhugezhan.md)

- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：族（基武将：诸葛瞻（zhugezhan））
- 技能：承望（`zhugezhan_zu_chengwang`）、纷势（`zhuge_zu_fenshi`）
- 审校状态：auto-draft

## 技能组与差异

### 承望（zhugezhan_zu_chengwang）

- 族诸葛瞻（zhugezhan_zu） · `zhugezhan_zu_chengwang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：转换技，每轮你首次使用一个花色的牌后，若体力值大于等于0，可对自己造成一点伤害，阳：然后从弃牌堆中获得X张花色不同的牌；阴：然后重铸至多X张与此牌花色相同的牌。（X为你已损失体力值+2）若你因此手牌数变为全场最多或最少，你可令一名角色回复一点体力。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/conversion-skill.ts`×1、`src/engine/game-actions/zu-zhuge-misc-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-brawl-phase.ts`×4、`checks/engine/_checks-zhuge-zu.ts`×4、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 纷势（zhuge_zu_fenshi）

- 族诸葛瞻（zhugezhan_zu） · `zhuge_zu_fenshi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每回合限一次，若有同族角色手牌数等于势力数，你的锦囊牌可额外结算一次。
  - 引用：实现 1 处（`src/engine/game-actions/fenshi-predicates.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-defs.ts`×3）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [武将体验族诸葛果，族诸葛瞻（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mobile=no&mod=viewthread&tid=2469329)
- [2] [族诸葛瞻武将体验（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mobile=no&mod=viewthread&tid=2465985)
- [3] [三国杀:诸葛瞻 武将词条（承望/纷势）（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E8%AF%B8%E8%91%9B%E7%9E%BB)

### 承望

- 承望使用时机：转换技，每轮首次使用一个花色的牌后，若体力值不小于0，可对自己造成1点伤害；阳：从弃牌堆获得X张花色不同的牌，阴：重铸至多X张与此牌花色相同的牌（X为已损失体力值+2）。回合外使用桃、闪同样触发，弃牌堆花色不足时不要硬砸自己血。（来源：[1]）
- 承望回血触发：若发动后手牌数变为全场最多或最少，可令一名角色回1点体力；通过阴阳转换手牌量抢全场极值，配合回血收益。（来源：[1]）
- 承望每轮每种花色首次用牌后可触发一次；已损失体力越多，X越大，回收与重铸的牌量越高；自伤前先确认弃牌堆和手牌花色结构，避免亏牌又掉血。（来源：[3]）

### 纷势

- 纷势使用时机：每回合限一次，若有同族角色手牌数等于势力数，你的锦囊牌可额外结算一次；留意同族手牌与势力数是否对齐，对齐后再出锦囊吃重复结算。（来源：[1]）

### 其他要点

- 首轮一号位弃牌堆无牌时阳技能回收不到牌，不要在开局自伤砸血；阴技能重铸需手牌中有与所使用牌同花色的牌。理想节奏是阴阳来回转换，先阳回收其他花色，再阴重铸手牌最多的花色，反复拿牌回血。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族诸葛瞻）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 承望**（族诸葛瞻）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 承望**（族诸葛瞻）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 承望**（族诸葛瞻）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **回复 · 承望**（族诸葛瞻）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 纷势**（族诸葛瞻）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 纷势**（族诸葛瞻）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **复用 · 纷势**（族诸葛瞻）：与 族诸葛果、族诸葛诞 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugezhan_zu
```
