---
schema: 3
id: zhujun_shan
name: 闪朱儁
status: auto-draft
sourceHash: 969470c20a2649d06743896114bcf7a027e3ba09f1dfcc796dabd1de08e2d117
---

# 闪朱儁（zhujun_shan）

## 形态详情

- 技能组：闪朱儁（zhujun_shan）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：9（变体（闪））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`969470c20a26`
- 同族其他技能组（技能组不同，不合并）：[朱儁（zhujun）](../generals/zhujun.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 闪朱儁（zhujun_shan） | 4 / male / qun | `brawl` | 菜刀 / 强中 | 分敌、拒降 | auto-draft |

### 闪朱儁（zhujun_shan）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：闪（基武将：朱儁（zhujun））
- 技能：分敌（`zhujun_shan_fendi`）、拒降（`zhujun_shan_jujiang`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhujun_shan.json`。

## 技能组与差异

### 分敌（zhujun_shan_fendi）

- 闪朱儁（zhujun_shan） · `zhujun_shan_fendi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】指定唯一目标后，你可以展示该角色的至多X张手牌（X为你的体力上限）。若如此做，直到此【杀】结算结束，其只能使用或打出这些牌，当此【杀】对其造成伤害后，你获得其手牌或弃牌堆中的这些牌。
  - 引用：实现 5 处（`src/engine/game-actions/wangyun-zu-skills.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/zhujun-shan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-core.ts`×1、`checks/engine/_checks-skills-4b.ts`×1）；登记：否
- 文本一致性：一致

### 拒降（zhujun_shan_jujiang）

- 闪朱儁（zhujun_shan） · `zhujun_shan_jujiang`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：每回合限一次，当你于摸牌阶段外获得牌后，你可以弃置之，你每以此法弃置一张牌，当前回合角色本回合使用【杀】的次数便+1。
  - 引用：实现 5 处（`src/engine/game-actions/wangyun-zu-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-skills-25.ts`×8、`checks/engine/_checks-skills-4b.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [闪朱儁技能浅析丨策无失谟、征无遗虑的将领（站点：三国杀官方社区）](https://club.sanguosha.com/thread-1816862-1-1.html)
- [2] [《三国杀OL》闪朱儁技能浅析（站点：高手游）](https://m.gaoshouyou.com/zhuanqu/917730.html)
- [3] [三国杀闪朱儁 - 武将技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/720)

### 拒降使用时机

- 每回合限一次，当你于摸牌阶段外获得牌后，可弃置这些牌；每弃置一张牌，当前回合角色本回合使用杀的次数+1。回合外拿到的牌（分敌抢来的牌等）是触发素材，获得后先决定是否弃牌加刀。（来源：[1]）

### 拒降代价取舍

- 弃牌越多给当前回合角色加的杀次数越多，但自己手牌也随之减少；配合队友菜刀时弃牌加刀， solo 或自身防御紧张时保留手牌，不要为多刀把自己掏空。（来源：[1]）

### 分敌配合

- 使用杀指定唯一目标后展示其至多X张手牌（X为体力上限），直到杀结算结束其只能用这些牌响应；杀造成伤害后获得其手牌或弃牌堆中的这些牌；整体节奏是出杀封牌、拒降多杀、再分敌抢牌，回合外多囤杀以便回合内大胆发动拒降。（来源：[1]）

### 其他要点

- 不考虑青龙偃月刀、贯石斧配合时，需要自己权衡哪些摸牌阶段外获得的牌弃掉换杀次数；抢来的闪桃留作防御，多余手牌再用于弃牌加刀。（来源：[2]）

### 分敌

- 分敌可封印对面手牌并抢牌，拒降给自己或队友多刀能力；拒降只在摸牌阶段外获得牌后触发，主动摸牌阶段摸到的牌不计入触发素材。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪朱儁）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 分敌**（闪朱儁）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 拒降**（闪朱儁）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **次数 · 拒降**（闪朱儁）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 拒降**（闪朱儁）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhujun_shan
```
