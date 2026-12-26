---
schema: 3
id: huangyueying
name: 黄月英 / 界黄月英
status: auto-draft
sourceHash: af008963bd0675e1e10cc00ad05614719b266dd1de155d9a89bee845daa53fba
---

# 黄月英 / 界黄月英（huangyueying）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：黄月英（huangyueying）、界黄月英（huangyueying_jie）
- 定位：牌差 / 多摸牌
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`af008963bd06`
- 同族其他技能组（技能组不同，不合并）：[谋黄月英（huangyueying_mou）](../generals/huangyueying_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/huangyueying.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 黄月英（huangyueying） | 3 / female / shu | `classic2013`、`balance`、`balance_ext` | 牌差 / 多摸牌 | 集智、奇才 | auto-draft |
| 界黄月英（huangyueying_jie） | 3 / female / shu | `brawl` | 牌差 / 多摸牌 | 集智、奇才 | auto-draft |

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

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 集智爆发：每使用一张非转化锦囊摸1张，先用无中/顺手/铁索重铸等低风险锦囊滚雪球，再决定是否用关键锦囊；手里锦囊越多越要留防御牌，别为了过牌把闪/桃全打光。
- 当前集智版本：使用非转化锦囊摸1；若摸到的是基本牌，可视情况弃置该基本牌令本回合手牌上限+1，防御压力大/手牌溢出时用，缺杀闪时优先保留基本牌。
- 奇才：使用锦囊无距离限制，顺手/兵粮可跨距离控关键目标；界黄月英的防具被其他角色弃置时取消，优先装备八卦/仁王/藤甲等防具，不怕被拆。
- 锦囊不要乱用：无懈要留给关键锦囊；顺手/过河拆桥优先拆敌方核心防具/距离/桃闪；铁索重铸可当集智过牌，也可连环敌方核心配合属性伤害。
- 3血脆皮：手牌上限低，爆发后容易空城被集火；回合外至少留闪/桃/无懈，没有防御牌时宁可少用一张锦囊。
- 集智是滚雪球技能：先用容易产生收益的锦囊，再用杀/装备收尾；手牌溢出时优先处理多余锦囊而不是弃掉闪桃。
- 界黄月英防具被拆无效，可更大胆地挂防具；但仍怕强命和体力流失。

来源：[黄月英使用攻略（三国杀官方社区）](https://club.sanguosha.com/thread-67058-1-1.html)、[界黄月英玩法介绍（三国杀移动版官网）](https://www.sanguosha.cn/pc/hero-detail-203.html)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（黄月英、界黄月英）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 集智**（黄月英、界黄月英）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **机制 · 奇才**（黄月英、界黄月英）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 奇才**（黄月英、界黄月英）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **代价 · 集智**（界黄月英）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 集智**（界黄月英）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **代价 · 奇才**（界黄月英）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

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

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huangyueying
```
