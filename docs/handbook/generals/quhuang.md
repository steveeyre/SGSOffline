---
schema: 3
id: quhuang
name: 屈晃
status: auto-draft
sourceHash: 8774530668bec021d05a6b77ce39d5c51f1975d806b2502179a826d9ca1c7c40
guideCovers: ["代价取舍·切谏","补牌分配·切谏"]
---

# 屈晃（quhuang）

## 形态详情

- 技能组：屈晃（quhuang）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`8774530668be`

- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：无
- 副标签：牌差/破坏手牌
- 技能：切谏（`quhuang_qiejian`）、泥首（`quhuang_nishou`）
- 审校状态：auto-draft

## 技能组与差异

### 切谏（quhuang_qiejian）

- 屈晃（quhuang） · `quhuang_qiejian`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当一名角色失去最后的手牌后，你可以与其各摸一张牌，然后你选择一项：1.弃置你或其场上一张牌；2.你本轮不能对其发动此技能。
  - 引用：实现 5 处（`src/engine/game-actions/skill-core.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/control.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-spec-optional-19.ts`×2、`checks/engine/_checks-zero-assert.ts`×2、`checks/engine/_checks-brawl-offense-80.ts`×1）；登记：否
- 文本一致性：一致

### 泥首（quhuang_nishou）

- 屈晃（quhuang） · `quhuang_nishou`（锁定技（locked）；on_lose_equip）
  - 权威描述：锁定技，当你装备区里的牌进入弃牌堆后，你选择一项：1.将此牌当【闪电】使用；2.于本阶段结束时与一名全场手牌数最少的角色交换手牌且本阶段你不能再发动此项效果。
  - 引用：实现 5 处（`src/engine/game-actions/quhuang-skills.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/control.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_checks-skills-2.ts`×2、`checks/engine/_checks-brawl-offense-80.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [消除武将信息差：屈晃切谏与泥首技能分析（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?authorid=1840818&mod=viewthread&tid=2347719)
- [2] [三国杀屈晃武将技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/535)

### 切谏

- 当一名角色失去最后的手牌后，你与其各摸一张牌，然后选择一项：弃置你或其场上一张牌；或你本轮不能对其发动此技能。（来源：[1]）
- **代价取舍**：对敌人发动切谏，弃掉其关键装备或判定区牌；一张手牌换敌人一张关键装备不亏。对队友发动时，优先拆自己没用的装备牌，不拆队友防御。（来源：[1]）
- **补牌分配**：空城队友可借切谏连营补牌；自己回合内失去最后手牌触发泥首换牌后，可再次联动切谏过牌。（来源：[1]）
- 若不想本轮反复对同一目标触发，可选“本轮不能对其发动”；队友手牌少、需要持续连营时，不要封自己的切谏。（来源：[1]）
- 切谏在团队角色失去最后手牌后补牌，定位是辅助连营将；优先跟能主动空城的队友（连营、放权、制衡系）配合。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（屈晃）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 切谏**（屈晃）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 切谏**（屈晃）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · 泥首**（屈晃）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=quhuang
```
