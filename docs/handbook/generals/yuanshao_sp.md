---
schema: 3
id: yuanshao_sp
name: SP袁绍
status: auto-draft
sourceHash: 11c192e372d15c6d02efdf1131e95361eca002ca92705f1d170043f0e6c6deba
---

# SP袁绍（yuanshao_sp）

## 形态详情

- 技能组：SP袁绍（yuanshao_sp）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：17（变体（SP）；无检查引用：会盟；无检查引用：雄望）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`11c192e372d1`
- 同族其他技能组（技能组不同，不合并）：[界袁绍（yuanshao_jie）](../generals/yuanshao_jie.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP袁绍（yuanshao_sp） | 4 / male / qun | `brawl` | 牌差 / 多摸牌 | 会盟、雄望 | auto-draft |

### SP袁绍（yuanshao_sp）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：会盟（`yuanshao_sp_huimeng`）、雄望（`yuanshao_sp_xiongwang`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 雄望**：「雄望」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **补牌分配 · 雄望**：「雄望」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 会盟（yuanshao_sp_huimeng）

- SP袁绍（yuanshao_sp） · `yuanshao_sp_huimeng`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为牌的目标时，你可以与使用者同时明置若干张牌，若两者有相同花色，你重铸你所有明置牌或转移此牌的唯一目标。
  - 引用：实现 2 处（`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/yuanshao-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 雄望（yuanshao_sp_xiongwang）

- SP袁绍（yuanshao_sp） · `yuanshao_sp_xiongwang`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，若你使用基本牌和摸两张牌的次数相同，你使用【杀】无次数限制，锦囊牌视为【无中生有】。
  - 引用：实现 2 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/yuanshao-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP袁绍）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 会盟**（SP袁绍）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 会盟**（SP袁绍）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 雄望**（SP袁绍）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 雄望**（SP袁绍）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yuanshao_sp
```
