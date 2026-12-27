---
schema: 3
id: fuwan
name: 伏完 / 界伏完
status: auto-draft
sourceHash: e3b36c7da6e3c319945d4e55b32cdb5feb315aca10111eb4a3f39e62f3c226cb
---

# 伏完 / 界伏完（fuwan）

## 形态详情

- 技能组：伏完（fuwan）、界伏完（fuwan_jie）
- 定位：菜刀 / 强中
- 合并形态数：2
- 审校优先级：7（变体（界）；长文本技能：谋溃）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`e3b36c7da6e3`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 伏完（fuwan） | 4 / male / qun | `balance`、`balance_ext` | 菜刀 / 强中 | 谋溃 | auto-draft |
| 界伏完（fuwan_jie） | 4 / male / qun | `brawl` | 菜刀 / 强中 | 谋溃 | auto-draft |

### 伏完（fuwan）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / qun
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：谋溃（`fuwan_moukui`）

### 界伏完（fuwan_jie）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：界（基武将：伏完（fuwan））
- 技能：谋溃（`fuwan_jie_moukui`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/fuwan.json`。

## 技能组与差异

### 谋溃（fuwan_moukui）

- 界伏完（fuwan_jie） · `fuwan_jie_moukui`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用牌指定一名其他角色为目标后，你可以选择一项：1.摸一张牌，此牌结算后若未造成过伤害，你弃置一张牌；2.弃置其一张牌，此牌结算后若未造成过伤害，其摸一张牌；背水：若此牌未造成过伤害，你失去1点体力。
  - 引用：实现 22 处（`src/engine/game-actions/card-play.ts`×10、`src/engine/game-actions/card-play-tail.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×2 等 7 个文件）；AI 3 处（`src/engine/local-ai.ts`×2、`src/engine/ai-synergy.ts`×1）；检查 19 处（`checks/engine/_checks-skills-2b.ts`×11、`checks/engine/_checks-spec-optional-31.ts`×4、`checks/engine/_variant-text-data.ts`×2 等 5 个文件）；登记：否
- 伏完（fuwan） · `fuwan_moukui`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】指定一名角色为目标后，你可以选择一项：1.摸一张牌；2.弃置该角色的一张牌。若如此做，当此【杀】被该角色的【闪】抵消时，其弃置你的一张牌。
  - 引用：实现 9 处（`src/engine/game-actions/card-play.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/options.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-synergy.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-spec-optional-31.ts`×2、`checks/engine/_checks-skills-2b.ts`×1、`checks/engine/_legal-check.ts`×1 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [伏玩技能介绍与谋溃选择（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-detail-60.html)
- [2] [伏玩打法详解：谋溃拆牌与过牌时机（站点：九游）](https://www.9game.cn/news/8259483.html)

### 谋溃选择按目标手牌数与局势定

- 对方手牌多、大概率有闪时优先弃其一张压低命中率；自己缺牌过牌时再选摸一张；对方握有+1马、防具时拆装备价值最高。（来源：[1]）

### 形态差异

- 标伏完仅杀可触发谋溃，摸一/弃一后若杀被闪抵消，对方弃你一张牌；界伏完任意牌指定目标均可触发，摸牌项结算后未造成伤害自己弃一张，弃牌项结算后未造成伤害对方摸一张，背水再加失 1 点体力。（来源：[1]）

### 卖血安全线

- 杀大概率被闪时不要无脑谋溃拆牌，否则手牌/武器反被对方拆走；界伏完背水未造成伤害会失血，低血线不要开背水。（来源：[1]）

### 代价取舍

- 谋溃可弃手牌或装备；不要把自己的关键防具、坐骑弃出去；有连弩或青龙刀时，第一张杀可先骗闪，下一张再谋溃。（来源：[1]）

### 谋溃

- 近身位都是队友时，挂武器杀远位目标若敌方大概率有闪，可先不谋溃，避免武器被反拆。（来源：[1]）
- 手牌结构允许时古锭刀先藏手里，等能发动古锭刀特效时再挂出；断杀时先刷手气卡多留杀，避免前期断杀无法触发谋溃。（来源：[2]）

### 第一回合帮队友确立集火目标

- 谋溃掉敌方防具或防御马，为队友集火创造条件；第二回合目标状态变差后，谋溃转为致命压制。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（伏完、界伏完）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 谋溃**（伏完、界伏完）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 谋溃**（伏完、界伏完）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 谋溃**（界伏完）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=fuwan
```
