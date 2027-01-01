---
schema: 3
id: wangchen_zu
name: 族王沈
status: auto-draft
sourceHash: 337a54a77089935587bc1647c12e4fc963027a9c9daefb2182ad0a323ec36667
guideCovers: ["卖血安全线·岸然","发动时机·岸然","卖血安全线·告变","转化优先级·中流"]
---

# 族王沈（wangchen_zu）

## 形态详情

- 技能组：族王沈（wangchen_zu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：16（变体（族）；长文本技能：岸然；无检查引用：中流）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：10 条操作逻辑
- 本文件源哈希：`337a54a77089`

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 副标签：控制/限制出牌
- 技能：岸然（`wangchen_zu_anran`）、告变（`wangchen_zu_gaobian`）、中流（`wangchen_zu_zhongliu`）
- 审校状态：auto-draft

## 技能组与差异

### 岸然（wangchen_zu_anran）

- 族王沈（wangchen_zu） · `wangchen_zu_anran`（主动技（active）；on_action_start）
  - 权威描述：出牌阶段开始时，或当你受到伤害时，你可以选择一项：1.摸X张牌；2.令至多X名角色各摸一张牌（X为发动此技能的次数且至多为4）。若如此做，获得了“岸然”牌的角色于本回合使用的下一张牌不能为“岸然”牌。
  - 引用：实现 7 处（`src/engine/game-actions/wangchen-zu-skills.ts`×7）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-wangchen-zu.ts`×5、`checks/engine/_checks-spec-optional-17.ts`×2、`checks/engine/_checks-wang-zu.ts`×2）；登记：否
- 文本一致性：一致

### 告变（wangchen_zu_gaobian）

- 族王沈（wangchen_zu） · `wangchen_zu_gaobian`（锁定技（locked）；回合结束时（on_turn_end））
  - 权威描述：锁定技，其他角色的回合结束时，若本回合仅有一名角色受到过伤害，你令受伤角色选择一项：1.使用本回合进入弃牌堆的一张【杀】；2.失去一点体力。
  - 引用：实现 5 处（`src/engine/game-actions/wangchen-zu-skills.ts`×5）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-wang-zu.ts`×1、`checks/engine/_checks-wangchen-zu.ts`×1）；登记：否
- 文本一致性：一致

### 中流（wangchen_zu_zhongliu）

- 族王沈（wangchen_zu） · `wangchen_zu_zhongliu`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你使用牌时，若此牌不为同族角色的手牌，你武将牌上的技能视为未发动过。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/wangchen-zu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 3 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【族王沈武将攻略】弑君的告密者（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&tid=1612347&extra=page%3D6%26filter%3Ddigest%26orderby%3Dheats)
- [2] [【武将攻略】弑君的告密者——族王沈（站点：TapTap论坛）](https://www.taptap.cn/moment/643503996031469283)
- [3] [【武将攻略】弑君的告密者 族王沈（站点：4399手游论坛）](https://bbs.4399.cn/m/thread-tid-48206373)

### 岸然

- **发动时机**：出牌阶段开始时可主动发动1次，每次受到伤害后也能发动；发动次数X以标记记录在武将牌上，最多叠加到4。（来源：[1]）
- **卖血安全线**：想自己摸X张牌需发动后直接确定，想让X名角色各摸1张需先选定目标；岸然标记牌无法使用但可以打出（如响应决斗打出标记杀），本回合使用一张其他牌或回合结束后标记消失。（来源：[1]）
- **卖血安全线**：三血脆皮，卖血摸牌有上限；岸然牌不能当普通牌使用，留牌时把会被标记的牌与可打的牌分开，不要为叠标记把防御牌全压成岸然牌。（来源：[1]）
- 岸然没有发动次数限制，每次受伤都可以发动；出牌阶段开始主动发动一次，卖血后追加发动，标记次数最多4。（来源：[2]）
- 岸然摸到的牌带标记，不能使用但可打出；先选目标再确定是群体摸牌，直接确定是自己摸牌，点选顺序别反。（来源：[2]）
- 岸然标记最多叠加到岸然[4]；摸到的岸然牌可打出不能使用，使用一张其他牌或本回合结束后标记消失。（来源：[3]）
- 配合观微、鸿济类技能可在出牌阶段开始多发动一次；主动发动前先算好X是自己摸牌还是分队友，避免把关键牌标成岸然牌。（来源：[3]）

### 告变

- **卖血安全线**：自己的回合不触发告变；本回合多人受伤则不触发，只有单人受伤时才逼其交杀或掉血，配合队友单点集火可放大告变压制。（来源：[1]）
- 告变在其他角色回合结束时结算，锁定技不可被屏蔽；本回合仅一名角色受伤时才发动，受伤角色须交杀或失体力。（来源：[2]）

### 中流

- **转化优先级**：使用手牌区的牌才触发中流刷新；虚拟牌、弃牌堆牌不刷新，开济类出牌优先走手牌区可打牌路径。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族王沈）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 岸然**（族王沈）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **机制 · 告变**（族王沈）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **机制 · 中流**（族王沈）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 中流**（族王沈）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wangchen_zu
```
