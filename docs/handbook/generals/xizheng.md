---
schema: 3
id: xizheng
name: 郤正
status: auto-draft
sourceHash: 00e5f32f93a1508082dc0a6744e337995476452f817f28e3e13f45ff7602e1d4
---

# 郤正（xizheng）

## 形态详情

- 技能组：郤正（xizheng）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`00e5f32f93a1`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 郤正（xizheng） | 3 / male / shu | `brawl` | 牌差 / 多摸牌 | 耽意、文灿 | auto-draft |

### 郤正（xizheng）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：耽意（`xizheng_danyi`）、文灿（`xizheng_wenkan`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xizheng.json`。

## 技能组与差异

### 耽意（xizheng_danyi）

- 郤正（xizheng） · `xizheng_danyi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用牌指定目标后，若此牌与你使用的上一张牌有相同的目标，你可以摸X张牌（X为相同的目标数）。
  - 引用：实现 4 处（`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-response.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-4.ts`×3、`checks/engine/_legal-check.ts`×1）；登记：否
- 文本一致性：一致

### 文灿（xizheng_wenkan）

- 郤正（xizheng） · `xizheng_wenkan`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令至多两名体力值不同的其他角色依次选择一项：1.弃置两张花色不同的牌；2.令你本回合对其使用牌无距离与次数限制。
  - 引用：实现 9 处（`src/engine/game-actions/skill-resolve.ts`×4、`src/engine/game-actions/skill-asks.ts`×2、`src/engine/activation-preselect.ts`×1 等 5 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×3、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 13 处（`checks/engine/_checks-skills-4.ts`×6、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_legal-check.ts`×2 等 5 个文件）；登记：是
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【新杀22】加强后的郤正，顶级强度直逼阴间（站点：哔哩哔哩视频）](https://www.bilibili.com/video/BV1fy421h7QX/)
- [2] [[十周年]1月4日《三国杀十周年》版本更新公告（郤正技能调整）（站点：三国杀OL官网）](https://www.sanguosha.com/news/20240102_3977_0619)

### 文灿

- 出牌阶段限一次，令至多两名体力值不同的其他角色依次选择一项：弃置两张花色不同的牌，或令你本回合对其使用牌无距离与次数限制。（来源：[1]）

### 发动时机

- 文灿一般在出牌阶段前段先点敌方，逼其弃牌或为自己拿到对该目标超距不限次出杀的资格；两名被选角色体力值必须互异，开局先看场上体力差再选人。（来源：[1]）

### 代价取舍

- 拿到不限次项后别为了续杀把关键闪、桃打出去；配合诸葛连弩、丈八蛇矛这类稳定出杀装备，文灿的不限次最能放大耽意的连续摸牌。（来源：[1]）

### 耽意现行口径

- 此牌与上一张牌有相同的目标即可触发，摸牌数为相同的目标数（不再要求目标完全相同）。（来源：[2]）

### 文灿现行口径

- 目标为至多两名体力值不同的其他角色，选项2为你本回合对其使用牌无次数和距离限制（不再要求与你体力值不同）。（来源：[2]）

### 耽意

- 耽意摸牌优先补给自己续回合内输出；文灿选敌方时优先压其手牌结构，选队友时再考虑配合不限次出杀打集火。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（郤正）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 耽意**（郤正）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 文灿**（郤正）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 文灿**（郤正）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 文灿**（郤正）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 文灿**（郤正）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 文灿**（郤正）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xizheng
```
