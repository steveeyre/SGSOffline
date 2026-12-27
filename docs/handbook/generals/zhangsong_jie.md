---
schema: 3
id: zhangsong_jie
name: 界张松
status: auto-draft
sourceHash: affba3340391ed624409f7f3888a0fa56479d7af22ef1527a3debdb28982ebab
---

# 界张松（zhangsong_jie）

## 形态详情

- 技能组：界张松（zhangsong_jie）
- 定位：辅助 / 主动补牌
- 合并形态数：1
- 审校优先级：7（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`affba3340391`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界张松（zhangsong_jie） | 3 / male / shu | `brawl` | 辅助 / 主动补牌 | 强识、献图 | auto-draft |

### 界张松（zhangsong_jie）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：卖血
- 技能：强识（`zhangsong_qiangshi`）、献图（`zhangsong_xiantu`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhangsong_jie.json`。

## 技能组与差异

### 强识（zhangsong_qiangshi）

- 界张松（zhangsong_jie） · `zhangsong_qiangshi`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以观看一名其他角色的手牌并展示其中一张牌，然后你本阶段使用此类别的牌后可摸一张牌。
  - 引用：实现 11 处（`src/engine/turn-action-phase.ts`×4、`src/engine/game-actions/respond-target-pick.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 7 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-38.ts`×2、`checks/engine/_checks-skills-1.ts`×1）；登记：否
- 文本一致性：一致

### 献图（zhangsong_xiantu）

- 界张松（zhangsong_jie） · `zhangsong_xiantu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：其他角色出牌阶段开始时，你可以摸至多两张牌，然后交给其等量的牌。此阶段结束时，若其造成伤害小于你以此法交给其的牌数，你失去1点体力。
  - 引用：实现 6 处（`src/engine/game-state.ts`×2、`src/engine/turn-action-phase.ts`×2、`src/engine/game-actions/options.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-47.ts`×2、`checks/engine/_checks-preselect-options.ts`×1、`checks/engine/_checks-skills-1.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀界张松 - 武将技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/753)
- [2] [三国杀武将技能评析(张松)（站点：哔哩哔哩）](https://m.bilibili.com/opus/824066278346981449?bsource=toutiao_bilibilih5)
- [3] [【斗地主杂谈】张松献图（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/guide-info-64.html)
- [4] [咸话详情·界张松献图心得（站点：三国杀咸话社区）](https://xhgame.sanguosha.cn/newclub/detail.html?id=13036642)

### 强识补牌分配

- 出牌阶段开始时观看一名其他角色手牌并展示其中一张，本阶段使用与该牌类别相同的牌后可摸一张；先看队友手牌类别再出牌，优先把同类别的牌用在关键目标上，用一张摸一张滚起牌差。（来源：[1]）

### 献图给牌目标

- 其他角色出牌阶段开始时，摸至多两张牌然后交给其等量牌；牌交给队友辅助，适配其用牌习惯（菜刀给杀、辅助给锦囊装备），别把关键防御牌全交光。（来源：[1]）

### 献图卖血安全线

- 阶段结束时，若其造成的伤害小于你以此法交给其的牌数，你失去1点体力；给牌前先判断该回合能否打出足够伤害，队友饱满、用牌能力差或对阵卖血盾将时，宁可少献图甚至不献图，避免白白卖血。（来源：[1]）

### 献图

- 界版献图负面从“未杀死角色”放宽为“未造成伤害”，触发概率明显下降；但献图仍是把双刃剑，给牌后队友必须在本阶段打出伤害，否则自己掉血，残血回合尤其要克制献图冲动。（来源：[2]）
- 局势偏防守、队友在养状态发育时不需要献图带快攻；队友手牌饱满或用牌能力差时，多给的牌也会被丢弃，不如留牌自保。给牌前先想清楚队友这回合怎么用这些牌。（来源：[3]）

### 强识

- 强识是添头过牌技，看牌后按类别锁本阶段摸牌；观察敌方手牌可顺带判断其防御结构，出牌时先打已展示类别的牌吃摸牌，再处理其他类别的牌。（来源：[4]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界张松）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **风险**（界张松）：卖血标签：确认这一下不会直接进入对手斩杀线；有桃/救兵时再考虑吃伤害换收益。
- **时机 · 强识**（界张松）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 献图**（界张松）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **代价 · 献图**（界张松）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangsong_jie
```
