---
schema: 3
id: huanggai
name: 黄盖 / 界黄盖
status: auto-draft
sourceHash: e33320da13d5078c8c54c4013b4560f1420b0eb93d9c90bd0078756a0ba6314d
---

# 黄盖 / 界黄盖（huanggai）

## 形态详情

- 技能组：黄盖（huanggai）、界黄盖（huanggai_jie）
- 定位：牌差 / 爆发式牌差；菜刀 / 多刀
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`e33320da13d5`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 黄盖（huanggai） | 4 / male / wu | `classic2013`、`balance`、`balance_ext` | 牌差 / 爆发式牌差 | 苦肉 | auto-draft |
| 界黄盖（huanggai_jie） | 4 / male / wu | `brawl` | 菜刀 / 多刀 | 苦肉、诈降 | auto-draft |

### 黄盖（huanggai）

- 定位：牌差 / 爆发式牌差
- 体力/性别/势力：4 / male / wu
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：苦肉（`huanggai_kurou`）

### 界黄盖（huanggai_jie）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：界（基武将：黄盖（huanggai））
- 技能：苦肉（`huanggai_jie_kurou`）、诈降（`huanggai_zhaxiang`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/huanggai.json`。

## 技能组与差异

### 苦肉（huanggai_kurou）

- 界黄盖（huanggai_jie） · `huanggai_jie_kurou`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置一张牌，失去1点体力。
  - 引用：实现 12 处（`src/engine/game-actions/skill-use.ts`×6、`src/engine/general-meta.ts`×4、`src/engine/hand-tendency.ts`×1 等 4 个文件）；AI 10 处（`src/engine/local-ai-play.ts`×6、`src/engine/ai-keep.ts`×2、`src/engine/local-ai.ts`×2）；检查 22 处（`checks/engine/_checks-skills-1.ts`×8、`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-skills-3b.ts`×2 等 8 个文件）；登记：否
- 黄盖（huanggai） · `huanggai_kurou`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可失去1点体力，然后摸两张牌。
  - 引用：实现 10 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/general-meta.ts`×4、`src/engine/hand-tendency.ts`×1 等 4 个文件）；AI 8 处（`src/engine/local-ai-play.ts`×5、`src/engine/local-ai.ts`×2、`src/engine/ai-keep.ts`×1）；检查 16 处（`checks/engine/_checks-skills-1.ts`×5、`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-skills-3b.ts`×2 等 7 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 诈降（huanggai_zhaxiang）

- 界黄盖（huanggai_jie） · `huanggai_zhaxiang`（锁定技（locked）；on_hp_changed）
  - 权威描述：锁定技，当你失去1点体力后，你摸三张牌，然后若此时是你的出牌阶段，你本阶段：使用红色【杀】无距离限制且不能被【闪】响应、使用【杀】的次数上限+1。
  - 引用：实现 11 处（`src/engine/general-meta.ts`×8、`src/engine/game-actions/huanggai-skills.ts`×1、`src/engine/game-actions/responses/slash.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/modes/_checks-oddity.ts`×2、`checks/engine/_checks-core.ts`×1、`checks/engine/_checks-skills-2.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界黄盖技能分析与使用技巧（三国杀十周年）](https://sanguosha.game.360.cn/211282862/211290422/211378702.html)
- [2] [界黄盖使用技巧（聚侠网）](https://www.juxia.com/news/2014-9-9/126450.html)

### 先用牌再苦肉

- 出牌阶段先把能用的牌（锦囊、装备、非关键杀）打出，再弃置最不关键的一张发动苦肉，减少弃牌损失，并让诈降摸到的牌当回合用掉。（来源：[1]）

### 诈降后红杀无距离且不可闪、额外出一杀

- 红杀优先留给关键目标（脆皮核心/残血敌人），有酒时先酒杀再补红杀，别把红杀浪费在无关目标。（来源：[1]）

### 卖血安全线

- 4血黄盖苦肉后至少留1~2血并确认有桃/酒/队友保护，避免卖进对手补刀线；界黄盖每阶段只能苦肉一次，标准黄盖可多次卖血摸2但必须有桃或救援支撑。（来源：[1]）

### 诈降

- 回合外失去体力同样触发诈降摸3，但不获得红杀强化；被张春华等体力流失克制不了诈降，反而可被利用过牌。（来源：[1]）
- 诈降的红杀无距离/不可闪只在出牌阶段内生效，回合外响应借刀等仍按普通红杀计算。（来源：[2]）
- 丈八蛇矛可将两张红牌当红色杀使用，稳定触发诈降红杀效果。（来源：[2]）

### 形态差异

- 界黄盖靠苦肉+诈降稳定每回合摸3并强化红杀，不依赖连弩；标准黄盖靠多次苦肉换牌爆发，更依赖桃/酒与诸葛连弩。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（黄盖）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 苦肉**（黄盖、界黄盖）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 苦肉**（黄盖、界黄盖）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **定位**（界黄盖）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **次数 · 苦肉**（界黄盖）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 苦肉**（界黄盖）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · 诈降**（界黄盖）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 诈降**（界黄盖）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **目标 · 诈降**（界黄盖）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 诈降**（界黄盖）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huanggai
```
