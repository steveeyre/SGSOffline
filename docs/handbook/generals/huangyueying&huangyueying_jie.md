---
schema: 3
id: huangyueying
name: 黄月英 / 界黄月英
status: auto-draft
sourceHash: af008963bd0675e1e10cc00ad05614719b266dd1de155d9a89bee845daa53fba
---

# 黄月英 / 界黄月英（huangyueying）

## 形态详情

- 技能组：黄月英（huangyueying）、界黄月英（huangyueying_jie）
- 定位：牌差 / 多摸牌
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`af008963bd06`
- 同族其他技能组（技能组不同，不合并）：[谋黄月英（huangyueying_mou）](../generals/huangyueying_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 黄月英（huangyueying） | 3 / female / shu | `classic2013`、`balance`、`balance_ext` | 牌差 / 多摸牌 | 集智、奇才 | auto-draft |
| 界黄月英（huangyueying_jie） | 3 / female / shu | `brawl` | 牌差 / 多摸牌 | 集智、奇才 | auto-draft |

### 黄月英（huangyueying）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / shu
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：集智（`huangyueying_jizhi`）、奇才（`huangyueying_qicai`）

### 界黄月英（huangyueying_jie）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / shu
- 将池：`brawl`
- 变体关系：界（基武将：黄月英（huangyueying））
- 技能：集智（`huangyueying_jie_jizhi`）、奇才（`huangyueying_jie_qicai`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/huangyueying.json`。

## 技能组与差异

### 集智（huangyueying_jizhi）

- 界黄月英（huangyueying_jie） · `huangyueying_jie_jizhi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用一张非转化的锦囊牌时，你可以摸一张牌。若此牌为基本牌，你可以弃置此牌，令你本回合的手牌上限+1。
  - 引用：实现 14 处（`src/engine/game-actions/damage.ts`×3、`src/engine/game-actions/brawl-passive-new-skills.ts`×2、`src/engine/game-actions/jiangwei-sp-skills.ts`×2 等 10 个文件）；AI 6 处（`src/engine/ai-synergy.ts`×3、`src/engine/ai-keep.ts`×2、`src/engine/local-ai.ts`×1）；检查 12 处（`checks/engine/_checks-skills-1.ts`×7、`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_variant-text-data.ts`×2）；登记：否
- 黄月英（huangyueying） · `huangyueying_jizhi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用一张非延时锦囊牌时，你可以摸一张牌。
  - 引用：实现 13 处（`src/engine/game-actions/damage.ts`×3、`src/engine/game-actions/jiangwei-sp-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 10 个文件）；AI 4 处（`src/engine/ai-synergy.ts`×2、`src/engine/ai-keep.ts`×1、`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-skills-1.ts`×7、`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

### 奇才（huangyueying_qicai）

- 界黄月英（huangyueying_jie） · `huangyueying_jie_qicai`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，①你使用锦囊牌无距离限制；②当其他角色弃置你装备区里的防具牌时，取消之。
  - 引用：实现 18 处（`src/engine/game-actions/card-play-tricks.ts`×3、`src/engine/game-actions/huangyueying-skills.ts`×2、`src/engine/game-actions/respond.ts`×2 等 11 个文件）；AI 9 处（`src/engine/local-ai-play.ts`×6、`src/engine/ai-play-skill-offers.ts`×1、`src/engine/local-ai-play-candidates.ts`×1 等 4 个文件）；检查 2 处（`checks/engine/_variant-text-data.ts`×2）；登记：否
- 黄月英（huangyueying） · `huangyueying_qicai`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你使用锦囊牌无距离限制。
  - 引用：实现 18 处（`src/engine/game-actions/card-play-tricks.ts`×3、`src/engine/game-actions/huangyueying-skills.ts`×2、`src/engine/game-actions/respond.ts`×2 等 11 个文件）；AI 9 处（`src/engine/local-ai-play.ts`×6、`src/engine/ai-play-skill-offers.ts`×1、`src/engine/local-ai-play-candidates.ts`×1 等 4 个文件）；检查 1 处（`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [黄月英使用攻略（三国杀官方社区）](https://club.sanguosha.com/thread-67058-1-1.html)
- [2] [界黄月英玩法介绍（三国杀移动版官网）](https://www.sanguosha.cn/pc/hero-detail-203.html)

### 集智爆发

- 每使用一张非转化锦囊摸1张，先用无中/顺手/铁索重铸等低风险锦囊滚雪球，再决定是否用关键锦囊；手里锦囊越多越要留防御牌，别为了过牌把闪/桃全打光。（来源：[1]）

### 当前集智版本

- 使用非转化锦囊摸1；若摸到的是基本牌，可视情况弃置该基本牌令本回合手牌上限+1，防御压力大/手牌溢出时用，缺杀闪时优先保留基本牌。（来源：[1]）

### 奇才

- 使用锦囊无距离限制，顺手/兵粮可跨距离控关键目标；界黄月英的防具被其他角色弃置时取消，优先装备八卦/仁王/藤甲等防具，不怕被拆。（来源：[1]）

### 锦囊不要乱用

- 无懈要留给关键锦囊；顺手/过河拆桥优先拆敌方核心防具/距离/桃闪；铁索重铸可当集智过牌，也可连环敌方核心配合属性伤害。（来源：[1]）

### 3血脆皮

- 手牌上限低，爆发后容易空城被集火；回合外至少留闪/桃/无懈，没有防御牌时宁可少用一张锦囊。（来源：[1]）

### 集智是滚雪球技能

- 先用容易产生收益的锦囊，再用杀/装备收尾；手牌溢出时优先处理多余锦囊而不是弃掉闪桃。（来源：[2]）

### 其他要点

- 界黄月英防具被拆无效，可更大胆地挂防具；但仍怕强命和体力流失。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（黄月英、界黄月英）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 集智**（黄月英、界黄月英）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **机制 · 奇才**（黄月英、界黄月英）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 奇才**（黄月英、界黄月英）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **代价 · 集智**（界黄月英）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 集智**（界黄月英）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **代价 · 奇才**（界黄月英）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huangyueying
```
