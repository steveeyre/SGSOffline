---
schema: 3
id: zhanghua
name: 张华
status: auto-draft
sourceHash: 9e18a8a3cdda4631b789943667fb8340fbec306a03b127cdd049a0239703fc21
guideCovers: ["发动时机·剑合","卖血安全线·穿屋"]
---

# 张华（zhanghua）

## 形态详情

- 技能组：张华（zhanghua）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：10
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`9e18a8a3cdda`

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：弼昏（`zhanghua_bihun`）、剑合（`zhanghua_jianhe`）、穿屋（`zhanghua_chuanwu`）
- 审校状态：auto-draft

## 技能组与差异

### 弼昏（zhanghua_bihun）

- 张华（zhanghua） · `zhanghua_bihun`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你使用牌指定其他角色为目标时，若你的手牌数大于手牌上限，你取消之，然后若其为此牌的唯一目标，其获得之。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/card-use.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defense-11.ts`×2）；登记：否
- 文本一致性：一致

### 剑合（zhanghua_jianhe）

- 张华（zhanghua） · `zhanghua_jianhe`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段每名角色限一次，你可以重铸至少两张同名牌或装备牌，令一名角色选择一项：1.重铸等量张此类别的牌；2.受到你造成的1点雷电伤害。
  - 引用：实现 3 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-zero-assert.ts`×3、`checks/engine/_legal-check.ts`×1、`checks/repo/_selectors-check.ts`×1）；登记：是
- 文本一致性：一致

### 穿屋（zhanghua_chuanwu）

- 张华（zhanghua） · `zhanghua_chuanwu`（锁定技（locked）；on_damage_dealt）
  - 权威描述：锁定技，当你造成或受到伤害后，你失去武将牌上前X个技能直到回合结束（X为你的攻击范围）并摸本次失去的技能数张牌。
  - 引用：实现 2 处（`src/engine/game-actions/zhanghua-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-core.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 3 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [看了包会：三国杀OL武将张华 龙光射斗双剑化龙（站点：哔哩哔哩）](https://www.bilibili.com/opus/838870287611068451)
- [2] [三国杀张华武将技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/544)

### 弼昏

- 弼昏多数情况下是负面：手牌大于手牌上限时指定目标会取消并变送牌；3血4牌出牌不触发，结算节点在指定目标时；手牌过多时须先造成或受到伤害、失去弼昏后再正常用牌。（来源：[1]）
- 张华通过不断重铸牌造成雷电伤害；手牌多时不能正常用牌，出牌前先把手牌压到不超过上限，避免弼昏把关键牌送给唯一目标。（来源：[2]）

### 剑合

- **发动时机**：出牌阶段每名角色限一次；同名指两张杀、两张闪、两张顺手等同名牌，装备牌不用同名；先凑齐两张以上同类牌再发动，重铸选打雷或令其重铸看目标手牌结构。（来源：[1]）

### 穿屋

- **卖血安全线**：造成或受到伤害后会临时失去前X个技能（X为攻击范围），再摸等量牌；3血将，先算清失去技能期间弼昏等锁定技是否仍在生效，别在技能被封时强用牌送牌。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张华）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **机制 · 弼昏**（张华）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 弼昏**（张华）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **时机 · 剑合**（张华）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 剑合**（张华）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 穿屋**（张华）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 穿屋**（张华）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhanghua
```
