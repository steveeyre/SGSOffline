---
schema: 3
id: lvmeng_mou
name: 谋吕蒙
status: auto-draft
sourceHash: 4c42ab03d63fac58e3ae59ee4df4f5dd2814623349ba1cf3677be2d7e44f4e85
guideCovers: ["给牌目标·英博"]
---

# 谋吕蒙（lvmeng_mou）

## 形态详情

- 技能组：谋吕蒙（lvmeng_mou）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`4c42ab03d63f`
- 同族其他技能组（技能组不同，不合并）：[SP吕蒙（lvmeng_sp）](../generals/lvmeng_sp.md)、[界吕蒙（lvmeng_jie）](../generals/lvmeng_jie.md)

- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：谋（未找到同名基武将，按独立卡处理）
- 技能：横野（`lvmeng_mou_hengye`）、英博（`lvmeng_mou_yingbo`）
- 审校状态：auto-draft

## 技能组与差异

### 横野（lvmeng_mou_hengye）

- 谋吕蒙（lvmeng_mou） · `lvmeng_mou_hengye`（锁定技（locked）；on_damage_dealt）
  - 权威描述：锁定技，你造成伤害后，你令你本局游戏以下每个数值各+1（最多+3）：1.摸牌阶段额定摸牌数；2.出牌阶段使用【杀】次数；3.攻击范围；4.手牌上限。有数值+3后，你每回合开始时回复1点体力。
  - 引用：实现 6 处（`src/engine/game-state.ts`×2、`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-five-new-generals.ts`×1）；登记：否
- 文本一致性：一致

### 英博（lvmeng_mou_yingbo）

- 谋吕蒙（lvmeng_mou） · `lvmeng_mou_yingbo`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你使用的伤害牌若已有角色本轮使用过，则此牌造成的伤害改为火属性伤害且伤害+1；若本轮没有角色使用过，则此牌不能被响应且结算后你可将其交给一名其他角色。
  - 引用：实现 2 处（`src/engine/game-actions/five-new-generals-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-respond-branches.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-ai-strategy-ag.ts`×2、`checks/engine/_checks-five-new-generals.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [谋吕蒙横野英博技能说明（站点：三国杀一将成名官网）](https://x.sanguosha.com/news/20260325_5653_4315.html)
- [2] [新武将谋吕蒙机制评析（站点：小米游戏中心）](https://game.xiaomi.com/viewpoint/173427280_1766141985442_16)

### 横野

- 横野靠持续造成伤害叠加本局摸牌数、杀次数、攻击范围、手牌上限（各最多 +3）；数值 +3 后每回合开始回 1 血，杀死一名角色后横野重置，注意保留血线续发育。（来源：[1]）
- 横野成长需要回合数，前期避免无脑卖血，靠伤害叠数值后再进入强势期。（来源：[2]）

### 英博

- 英博不可被响应的那类伤害牌属于强中牌，结算后交牌前先确认场上队友位置，优先补给能继续输出的人。（来源：[2]）

### 其他要点

- **给牌目标**：本轮无人用过的伤害牌打出去不可被响应，结算后优先把这张牌交给己方菜刀或缺牌核心；不要把关键伤害牌交给敌方。（来源：[1]）
- 已有角色用过的同类伤害牌优先攒成火伤，打带藤甲的目标收益最高。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋吕蒙）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 横野**（谋吕蒙）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 横野**（谋吕蒙）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 横野**（谋吕蒙）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **目标 · 横野**（谋吕蒙）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **回复 · 横野**（谋吕蒙）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 英博**（谋吕蒙）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lvmeng_mou
```
