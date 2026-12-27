---
schema: 3
id: zhenji
name: 甄姬 / 界甄姬
status: auto-draft
sourceHash: 112a2ac2acde728d5d9028af41732fa35ff8b70ef4bcfc0aa6fd9a5977749258
---

# 甄姬 / 界甄姬（zhenji）

## 形态详情

- 技能组：甄姬（zhenji）、界甄姬（zhenji_jie）
- 定位：牌差 / 多摸牌
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`112a2ac2acde`
- 同族其他技能组（技能组不同，不合并）：[闪甄姬（zhenji_shan）](../generals/zhenji_shan.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 甄姬（zhenji） | 3 / female / wei | `classic2013`、`balance`、`balance_ext` | 牌差 / 多摸牌 | 洛神、倾国 | auto-draft |
| 界甄姬（zhenji_jie） | 3 / female / wei | `brawl` | 牌差 / 多摸牌 | 洛神、倾国 | auto-draft |

### 甄姬（zhenji）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / wei
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：洛神（`zhenji_luoshen`）、倾国（`zhenji_qingguo`）

### 界甄姬（zhenji_jie）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：界（基武将：甄姬（zhenji））
- 副标签：防御/肉盾
- 技能：洛神（`zhenji_jie_luoshen`）、倾国（`zhenji_qingguo`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhenji.json`。

## 技能组与差异

### 洛神（zhenji_luoshen）

- 界甄姬（zhenji_jie） · `zhenji_jie_luoshen`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以进行判定，并获得生效后的判定牌，然后若你本次获得的牌颜色均相同，你可以重复此流程；你的手牌上限 +X（X 为你本回合因“洛神”获得的牌数）。
  - 引用：实现 9 处（`src/engine/turn-start-phase.ts`×4、`src/engine/general-meta.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_variant-text-data.ts`×2、`checks/modes/_checks-oddity.ts`×2、`checks/engine/_checks-ai.ts`×1 等 5 个文件）；登记：否
- 甄姬（zhenji） · `zhenji_luoshen`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以进行判定，若结果为黑色，你获得此牌并可重复此流程。
  - 引用：实现 8 处（`src/engine/turn-start-phase.ts`×4、`src/engine/general-meta.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/modes/_checks-oddity.ts`×2、`checks/engine/_checks-ai.ts`×1、`checks/engine/_checks-skills-3.ts`×1 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 倾国（zhenji_qingguo）

- 甄姬（zhenji）、界甄姬（zhenji_jie） · `zhenji_qingguo`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可以将一张黑色手牌当【闪】使用或打出。
  - 引用：实现 4 处（`src/engine/hand-tendency.ts`×2、`src/engine/game-actions/dodge-response.ts`×1、`src/engine/general-meta.ts`×1）；AI 8 处（`src/engine/ai-synergy.ts`×4、`src/engine/ai-forecast.ts`×2、`src/engine/ai-respond-helpers.ts`×1 等 4 个文件）；检查 1 处（`checks/engine/_checks-ai.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀甄姬 技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/21)
- [2] [三国杀甄姬 技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-detail-21.html)
- [3] [攻略 | 突破后的甄姬，你还会玩么？（站点：搜狐）](https://www.sohu.com/a/259637246_535159)

### 定位

- 防御、过牌型武将，能转化大量闪；技能依赖判定结果，容易被贯石斧等强制造成伤害的牌针对。（来源：[1]）

### 洛神

- 准备阶段判定，黑色判定牌生效后获得之，若结果为黑色可重复流程。（来源：[2]）
- 洛神方差大，一直判红时发挥很废；拿到爆发牌后若无连弩，往往要弃置一大把基本牌。（来源：[3]）

### 倾国

- 黑色手牌当闪使用或打出；留黑色牌保证倾国防御的同时积攒伤害牌，可依靠一波爆发或装备连弩用杀击败敌人。（来源：[2]）

### 界洛神

- 准备阶段判定并获得生效后的判定牌，若本次获得的牌颜色均相同，可重复此流程；以此法获得的牌本回合不计入手牌上限。（来源：[3]）

### 倾国把黑色手牌当闪

- 黑牌即为闪，用闪时优先出差牌（不值钱的杀、多余黑装备），Key牌如AOE、无懈可击若非血线告急，留以左右局势，不要惜一时之命当闪。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（甄姬、界甄姬）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 洛神**（甄姬、界甄姬）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 洛神**（甄姬、界甄姬）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 洛神**（甄姬）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 倾国**（甄姬、界甄姬）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 倾国**（甄姬、界甄姬）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **复用 · 倾国**（甄姬）：与 界甄姬 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **留牌 · 洛神**（界甄姬）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **复用 · 倾国**（界甄姬）：与 甄姬 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhenji
```
