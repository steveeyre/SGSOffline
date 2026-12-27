---
schema: 3
id: zhangjiao
name: 张角 / 界张角
status: auto-draft
sourceHash: 2bd655be61f270688fd0a262db3e5d86e5aac35efb1638a859f2d89d10cf8d39
---

# 张角 / 界张角（zhangjiao）

## 形态详情

- 技能组：张角（zhangjiao）、界张角（zhangjiao_jie）
- 定位：直伤 / 技能直伤
- 合并形态数：2
- 审校优先级：21（变体（界）；长文本技能：雷击；主公技模式差异）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`2bd655be61f2`
- 同族其他技能组（技能组不同，不合并）：[闪张角（zhangjiao_shan）](../generals/zhangjiao_shan.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张角（zhangjiao） | 3 / male / qun | `balance`、`balance_ext` | 直伤 / 技能直伤 | 雷击、鬼道 | auto-draft |
| 界张角（zhangjiao_jie） | 3 / male / qun | `brawl` | 直伤 / 技能直伤 | 雷击、鬼道、黄天 | auto-draft |

### 张角（zhangjiao）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / male / qun
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：雷击（`zhangjiao_leiji`）、鬼道（`zhangjiao_guidao`）

### 界张角（zhangjiao_jie）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：界（基武将：张角（zhangjiao））
- 技能：雷击（`zhangjiao_jie_leiji`）、鬼道（`zhangjiao_jie_guidao`）、黄天（`zhangjiao_jie_huangtian`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhangjiao.json`。

## 技能组与差异

### 雷击（zhangjiao_leiji）

- 界张角（zhangjiao_jie） · `zhangjiao_jie_leiji`（被动技（passive）；判定时（on_judge））
  - 权威描述：①当你使用或打出【闪】时，或使用【闪电】时，你可以进行一次判定；②当你的判定牌生效后，若此牌为黑色，你可以选择一名角色，然后若此牌的花色为：♠，你对其造成2点雷电伤害；♣，你回复1点体力并对其造成1点雷电伤害。
  - 引用：实现 14 处（`src/engine/game-actions/judge.ts`×5、`src/engine/general-meta.ts`×4、`src/engine/hand-tendency.ts`×2 等 6 个文件）；AI 3 处（`src/engine/local-ai.ts`×2、`src/engine/ai-synergy.ts`×1）；检查 6 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-skills-2.ts`×1、`checks/engine/_checks-spec-optional-5.ts`×1 等 5 个文件）；登记：否
- 张角（zhangjiao） · `zhangjiao_leiji`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用或打出【闪】时，你可以令一名其他角色进行一次判定，若结果为：♠，你对其造成2点雷电伤害；♣，你回复1点体力并对其造成1点雷电伤害。
  - 引用：实现 8 处（`src/engine/general-meta.ts`×4、`src/engine/game-actions/judge.ts`×2、`src/engine/hand-tendency.ts`×2）；AI 2 处（`src/engine/ai-synergy.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_pending-coverage-check.ts`×1、`checks/engine/_variant-text-data.ts`×1、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

### 鬼道（zhangjiao_guidao）

- 张角（zhangjiao） · `zhangjiao_guidao`（被动技（passive）；判定时（on_judge））
  - 权威描述：当一名角色的判定牌生效前，你可以打出一张黑色牌替换之。
  - 引用：实现 6 处（`src/engine/general-meta.ts`×2、`src/engine/turn-judge-phase.ts`×2、`src/engine/game-actions/respond-simple.ts`×1 等 4 个文件）；AI 4 处（`src/engine/ai-forecast.ts`×1、`src/engine/ai-respond-branches.ts`×1、`src/engine/ai-synergy.ts`×1 等 4 个文件）；检查 3 处（`checks/modes/_checks-oddity.ts`×2、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界张角（zhangjiao_jie） · `zhangjiao_jie_guidao`（被动技（passive）；判定时（on_judge））
  - 权威描述：当一名角色的判定牌生效前，你可以打出一张黑色牌替换之，然后若你打出的牌为♠2~9，你摸一张牌。
  - 引用：实现 9 处（`src/engine/turn-judge-phase.ts`×4、`src/engine/game-actions/respond-simple.ts`×2、`src/engine/general-meta.ts`×2 等 4 个文件）；AI 6 处（`src/engine/ai-respond-branches.ts`×2、`src/engine/local-ai.ts`×2、`src/engine/ai-forecast.ts`×1 等 4 个文件）；检查 4 处（`checks/engine/_variant-text-data.ts`×2、`checks/modes/_checks-oddity.ts`×2）；登记：否
- 文本一致性：存在 2 种不同描述

### 黄天（zhangjiao_huangtian）

- 界张角（zhangjiao_jie） · `zhangjiao_jie_huangtian`（被动技（passive）；使用牌时（on_use_card）；主公技）
  - 权威描述：主公技，其他群势力角色的出牌阶段限一次，该角色可以交给你一张【闪】或【闪电】。
  - 引用：实现 1 处（`src/engine/game-actions/lord-more-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-state.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [张角、界张角玩法解析（小米游戏中心）](https://game.xiaomi.com/viewpoint/1127866428_1588738480174_16)
- [2] [三国杀界张角玩法介绍（三国杀移动版官网）](https://www.sanguosha.cn/hero-detail-149.html)

### 雷击核心

- 使用或打出闪、使用闪电时判定；黑桃对一名角色造成2点雷伤，梅花回复1点体力并可造成1点雷伤；优先打被铁索连环或脆皮/集火目标，残血时梅花也能自救。（来源：[1]）

### 留牌

- 手里至少留闪+黑桃/梅花牌；没有闪时张角近乎白板，防具和+1马常因手牌紧难装备；被拆迁队拆光手牌最怕，需要补牌队友（刘备、刘协、司马懿等）。（来源：[1]）

### 鬼道

- 用黑色牌替换判定牌，适用于自己的雷击/闪电，也可改队友乐不思蜀/兵粮寸断（只能改黑；替队友改红桃乐需谨慎）；替换后获得原判定牌，界张角用黑桃2~9改判还摸1张。（来源：[1]）

### 配合与克制

- 队友可用杀主动打有闪的张角触发雷击；和司马懿双改判、甄姬洛神、刘协/界刘备补牌配合好；怕拆迁、强命和先手集火。（来源：[1]）

### 黄天

- 主公技，其他群势力角色出牌阶段限一次可交给你一张闪或闪电；无主公位模式不生效。（来源：[1]）

### 标/界差异

- 标张角雷击只有黑桃2伤；界张角黑桃2伤、梅花回1并造成1点雷伤，且自己的乐/兵判定也能触发雷击，被队友用乐兵刷判定时收益更高。（来源：[1]）

### 雷击可威慑敌人

- 若能发动应优先打被连环或脆弱角色，或在自己残血时用梅花回血。（来源：[2]）

### 雷击

- 鬼道除改自己雷击外，也能改敌方关键判定/破坏其节奏。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张角、界张角）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 雷击**（张角）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 雷击**（张角、界张角）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **回复 · 雷击**（张角、界张角）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 鬼道**（张角、界张角）：判定前检查改判牌/花色；只为关键判定（乐/兵粮/闪电/八卦等）交牌。
- **结算 · 鬼道**（张角、界张角）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 鬼道**（张角、界张角）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 雷击**（界张角）：判定前检查改判牌/花色；只为关键判定（乐/兵粮/闪电/八卦等）交牌。
- **留牌 · 雷击**（界张角）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 黄天**（界张角）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 黄天**（界张角）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **模式 · 黄天**（界张角）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangjiao
```
