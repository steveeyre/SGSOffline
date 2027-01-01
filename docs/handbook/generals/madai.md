---
schema: 3
id: madai
name: 界马岱
status: auto-draft
sourceHash: b700a4e327596ef82db97a3bbb6e073e66febb8ab1b751cc5187e2206198723c
---

# 界马岱（madai）

## 形态详情

- 技能组：界马岱（madai）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：7（变体（界））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`b700a4e32759`

- 体力/性别/势力：4 / male / shu
- 将池：`balance_ext`、`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：马术（`madai_mashu`）、潜袭（`madai_qianxi`）
- 审校状态：auto-draft

## 技能组与差异

### 马术（madai_mashu）

- 界马岱（madai） · `madai_mashu`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你计算与其他角色的距离-1。
  - 引用：实现 1 处（`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-5.ts`×1）；登记：否
- 文本一致性：一致

### 潜袭（madai_qianxi）

- 界马岱（madai） · `madai_qianxi`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以展示一张牌，令距离为1的其他角色本回合不能使用或打出与展示牌颜色相同的手牌。若如此做，你本回合使用此牌造成的伤害+1。
  - 引用：实现 6 处（`src/engine/turn-start-phase.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1 等 5 个文件）；AI 3 处（`src/engine/local-ai.ts`×2、`src/engine/ai-keep-context.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-offense-21.ts`×2、`checks/engine/_checks-spec-optional-49.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界马岱技能分析：潜袭封色与加伤（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&ordertype=1&tid=1800216)
- [2] [界马岱前瞻：铁索酒火杀压制（站点：小米游戏中心）](https://game.xiaomi.com/viewpoint/1624366642_1756434275460_13)

### 马术

- 锁定技，你计算与其他角色的距离 -1；配合潜袭，少人数模式下基本可以贴脸封到多数目标。（来源：[1]）

### 潜袭

- 出牌阶段开始时展示一张牌，距离为 1 的其他角色本回合不能使用或打出与这张牌颜色相同的手牌；你本回合使用这张牌造成的伤害 +1。（来源：[1]）
- 摸到 AOE 时也可触发潜袭：亮万剑封闪桃，亮南蛮封黑杀；菜刀断杀时优先找包养补牌。（来源：[1]）
- 潜袭从单目标改为范围技能，所有距离 1 以内的角色都被封同色牌；一号位主公位可封到二、三、七、八号位。（来源：[2]）
- 潜袭失去了旧版摸一弃一的小过牌，本身摸牌白；手牌到位时再一锤定音，不要在断杀断牌时硬开潜袭。（来源：[2]）

### 其他要点

- 展示红牌封对面的闪、桃，展示黑牌封黑杀、无懈、酒；酒加红杀可打暴击秒脆皮。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界马岱）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 马术**（界马岱）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 马术**（界马岱）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **复用 · 马术**（界马岱）：与 星马岱 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 潜袭**（界马岱）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **目标 · 潜袭**（界马岱）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=madai
```
