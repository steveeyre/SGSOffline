---
schema: 3
id: liubiao
name: 刘表
status: auto-draft
sourceHash: 1e8c4a37fbab4613ff5e93cac804dcec4d14389adfc0a235b8003f8119f9ed43
---

# 刘表（liubiao）

## 形态详情

- 技能组：刘表（liubiao）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：8
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`1e8c4a37fbab`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 刘表（liubiao） | 4 / male / qun | `brawl` | 牌差 / 多摸牌 | 自守、宗室 | auto-draft |

### 刘表（liubiao）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：自守（`liubiao_zishou`）、宗室（`liubiao_zongshi`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/liubiao.json`。

## 技能组与差异

### 自守（liubiao_zishou）

- 刘表（liubiao） · `liubiao_zishou`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：出牌阶段，你使用的牌结算结束后，你可以获得牌堆中所有与此牌花色点数均相同的牌。若如此做，本回合你不能对其他角色使用牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/liubiao-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-b23.ts`×4、`checks/engine/_checks-spec-optional.ts`×1）；登记：否
- 文本一致性：一致

### 宗室（liubiao_zongshi）

- 刘表（liubiao） · `liubiao_zongshi`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：回合开始时，你可以防止你本回合造成的伤害，且判定阶段和弃牌阶段的效果改为重铸一张牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/liubiao-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-b23.ts`×1、`checks/engine/_checks-spec-optional.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（刘表）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 自守**（刘表）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 自守**（刘表）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **留牌 · 自守**（刘表）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 宗室**（刘表）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 宗室**（刘表）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **边界 · 宗室**（刘表）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liubiao
```
