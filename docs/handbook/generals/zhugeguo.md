---
schema: 3
id: zhugeguo
name: 诸葛果
status: auto-draft
sourceHash: 4c50f170a0d16e7fa3c33c0dd052aae226a0fa646a12291cd8a93e6c3998fe0e
guideCovers: ["判定与控顶·羽化","补牌分配·羽化"]
---

# 诸葛果（zhugeguo）

## 形态详情

- 技能组：诸葛果（zhugeguo）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`4c50f170a0d1`
- 同族其他技能组（技能组不同，不合并）：[族诸葛果（zhugeguo_zu）](../generals/zhugeguo_zu.md)

- 体力/性别/势力：3 / female / shu
- 将池：`brawl`
- 变体关系：无
- 技能：祈禳（`zhugeguo_qirang`）、羽化（`zhugeguo_yuhua`）
- 审校状态：auto-draft

## 技能组与差异

### 祈禳（zhugeguo_qirang）

- 诸葛果（zhugeguo） · `zhugeguo_qirang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当装备牌进入你的装备区后，你可以获得牌堆中的一张锦囊牌。若此牌为普通锦囊牌，你本回合使用此牌时可以多选择一个目标。
  - 引用：实现 1 处（`src/engine/game-actions/zhugeguo-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

### 羽化（zhugeguo_yuhua）

- 诸葛果（zhugeguo） · `zhugeguo_yuhua`（锁定技（locked）；回合结束时（on_turn_end））
  - 权威描述：锁定技，①非基本牌不计入你的手牌上限；②结束阶段，若你的手牌数大于体力上限，你观看牌堆顶的 X 张牌（X 为你的手牌类别数），将其中任意数量的牌置于牌堆顶，然后将其余的牌置于牌堆底
  - 引用：实现 2 处（`src/engine/game-actions/zhugeguo-skills.ts`×1、`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-brawl-state.ts`×4、`checks/engine/_checks-brawl-offense-84.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 2 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀诸葛果技能介绍：祈禳/羽化（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-detail-302.html)
- [2] [三国杀诸葛果各版本技能一览（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E8%AF%B8%E8%91%9B%E6%9E%9C)
- [3] [OL移动版诸葛果玩法攻略（站点：游侠网）](https://gl.ali213.net/html/2017-6/176501.html)

### 祈禳

- 装备牌进入装备区即触发祈禳（自己使用、队友上装备、交换装备都算）；一次交换多张装备也只获得一张锦囊。（来源：[1]）
- 诸葛果无稳定过牌，额外手牌上限主要在中乐不思蜀时少弃牌；祈禳依赖装备牌密度，没有包养时裸摸装备期望有限，屯锦囊装备等装备进区再联动。（来源：[3]）

### 羽化

- **判定与控顶**：结束阶段手牌超过体力上限时按手牌类别数观顶牌；想让即将判定的角色拿到指定牌就置顶，想隐藏信息就置底，留意后续判定顺序。（来源：[1]）
- **补牌分配**：非基本牌（锦囊、装备）屯在手里不计上限，可留锦囊与装备等下回合祈禳摸牌或爆发；手牌类别越多观顶牌数越多，平时保留不同类别牌提高控顶价值。（来源：[1]）
- 羽化观牌堆顶两张：一张置顶或置底，获得另一张；祈禳普通锦囊牌指定唯一目标时可多指定一个目标，配合队友压血线。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（诸葛果）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 祈禳**（诸葛果）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **机制 · 羽化**（诸葛果）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 羽化**（诸葛果）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugeguo
```
