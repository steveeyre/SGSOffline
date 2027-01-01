---
schema: 3
id: menghuo_jie
name: 界孟获
status: auto-draft
sourceHash: e8ce8fe6f354d2459efc2065a623f13e77c570a0f0c550700303062893b8adb7
guideCovers: ["发动时机·再起","补牌分配·再起"]
---

# 界孟获（menghuo_jie）

## 形态详情

- 技能组：界孟获（menghuo_jie）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：7（变体（界））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`e8ce8fe6f354`
- 同族其他技能组（技能组不同，不合并）：[孟获（menghuo）](../generals/menghuo.md)、[谋孟获（menghuo_mou）](../generals/menghuo_mou.md)、[SP孟获（menghuo_sp）](../generals/menghuo_sp.md)

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：界（基武将：孟获（menghuo））
- 技能：祸首（`menghuo_jie_huoshou`）、再起（`menghuo_jie_zaiqi`）
- 审校状态：auto-draft

## 技能组与差异

### 祸首（menghuo_huoshou）

- 界孟获（menghuo_jie） · `menghuo_jie_huoshou`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，【南蛮入侵】对你无效；当其他角色使用【南蛮入侵】指定目标后，你代替其成为此牌造成的伤害的来源。当其他角色受到【南蛮入侵】造成的伤害时，你可以弃一张牌令此伤害+1。
  - 引用：实现 5 处（`src/engine/game-actions/weizi-skills.ts`×3、`src/engine/game-actions/card-play-tricks.ts`×1、`src/modes/Roguelike/roguelike-campaigns.ts`×1）；AI 2 处（`src/engine/ai-locked-play.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/modes/Roguelike/_selfplay-roguelike.ts`×2、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 再起（menghuo_zaiqi）

- 界孟获（menghuo_jie） · `menghuo_jie_zaiqi`（主动技（active）；回合结束时（on_turn_end））
  - 权威描述：弃牌阶段结束时，你可以令至多X名角色各选择一项（X为本回合置入弃牌堆的红色牌数量）：1.摸一张牌；2.令你回复1点体力。
  - 引用：实现 5 处（`src/engine/game-actions/weizi-skills.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-spec-optional-31.ts`×2、`checks/engine/_checks-weizi.ts`×2、`checks/engine/_skill-confirm-policy.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [蛮夷之怒——界孟获（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/guide-info-83.html)
- [2] [三国杀：背黑锅我来，送死，你去！孟获解析（站点：搜狐）](https://www.sohu.com/a/394416230_120676382)
- [3] [孟获 武将技能词条（站点：三国杀 Wiki·Fandom）](https://sanguosha.fandom.com/zh/wiki/%E5%AD%9F%E8%8E%B7?mobileaction=toggle_view_desktop&section=1&veaction=editsource)

### 祸首

- 祸首为锁定技：南蛮入侵对你无效；他人使用南蛮指定目标后，你代替其成为此牌伤害来源，队友李典等靠南蛮打伤害的武将在你身边是双刃剑。（来源：[2]）

### 再起

- **发动时机**：触发时点在弃牌阶段结束时；本回合红牌进弃牌堆越多，可选人数越多，无中、红杀、万剑、桃、红拆红顺等都计入红色牌。（来源：[1]）
- **补牌分配**：谁最需要牌就给谁摸牌，优先级大致为即将输出位＞手牌利用率高的＞被集火位＞咸鱼位；想回血时选对牌需求不高的队友，由其选择令你回血。（来源：[1]）
- 再起数不够时优先把名额给缺牌队友；自己血量低、回合外无防御时，再选择让队友选回血项。（来源：[2]）
- 红色牌战略价值高：桃、红杀、红闪、红桃锦囊都会进入弃牌堆，出牌时留意保留红色牌以撑起再起人数。（来源：[2]）
- 界孟获再起在弃牌阶段结束结算，出牌阶段和回合外打进弃牌堆的红牌都计入；被南蛮/决斗打出的杀、被技能弃置的红牌同样计入。（来源：[3]）
- 再起是纯正面技能，划水稳定也能摸到牌或回血；不要为贪摸牌把回血名额留给不缺牌的角色。（来源：[3]）

### 其他要点

- 优势局求稳给牌，劣势局求险回血；选项由被选角色自己决定，不是你代其选择摸牌或回血。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界孟获）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **机制 · 祸首**（界孟获）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **边界 · 祸首**（界孟获）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 再起**（界孟获）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **留牌 · 再起**（界孟获）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **回复 · 再起**（界孟获）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=menghuo_jie
```
