---
schema: 3
id: caoying
name: 曹婴
status: auto-draft
sourceHash: dd2bc348f6f02f4be0d34cccc212f6e7cab50118133d2ff8d339e2e463a4d882
guideCovers: ["补牌分配·凌人"]
---

# 曹婴（caoying）

## 形态详情

- 技能组：曹婴（caoying）
- 定位：菜刀 / 加伤
- 合并形态数：1
- 审校优先级：8（长文本技能：凌人）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`dd2bc348f6f0`

- 体力/性别/势力：4 / female / wei
- 将池：`brawl`
- 变体关系：无
- 技能：凌人（`caoying_lingren`）、伏间（`caoying_fujian`）
- 审校状态：auto-draft

## 技能组与差异

### 凌人（caoying_lingren）

- 曹婴（caoying） · `caoying_lingren`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：出牌阶段限一次，当你使用【杀】或伤害类锦囊牌指定目标后，你可以猜测其中一名目标角色的手牌区中是否有基本牌、锦囊牌或装备牌。若你猜对：至少一项，此牌对其造成的伤害+1；至少两项，你摸两张牌；三项，你获得技能“奸雄”和“行殇”直到你的下个回合开始。
  - 引用：实现 3 处（`src/engine/game-actions/caoying-skills.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

### 伏间（caoying_fujian）

- 曹婴（caoying） · `caoying_fujian`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以观看一名其他角色的X张手牌（X为你的体力值）。
  - 引用：实现 11 处（`src/engine/game-actions/caoying-skills.ts`×7、`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/activation-preselect.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-offense-78.ts`×1、`checks/engine/_checks-liuling-yuanhuan-fuqian-yangzhi.ts`×1、`checks/engine/_checks-preselect-five.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [SSS级新武将曹婴完整攻略（站点：搜狐）](https://www.sohu.com/a/298547708_535159)
- [2] [曹婴武将技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/353)

### 凌人

- 凌人出牌阶段限一次，只有使用【杀】或伤害类锦囊（决斗、火攻、南蛮入侵、万箭齐发）指定目标后才能发动，非伤害牌不能触发。（来源：[1]）
- 伏间为锁定技，结束阶段随机观看一名其他角色的X张手牌（X为全场手牌数最少角色的手牌数），把看到的信息记到下回合凌人的猜测上。（来源：[1]）
- 凌人按猜对项数结算：1项伤害+1，2项摸两张牌，3项才获得奸雄和行殇；不要把2项效果当成额外出杀次数。（来源：[2]）
- 伏间看到的手牌信息用于下一轮出牌规划，也直接服务凌人猜牌；出牌阶段先想清楚凌人打谁，再决定伤害牌的出手顺序。（来源：[2]）

### 伏间

- 猜测目标手牌类型前，先结合伏间观看过的手牌和已知信息判断；未知手牌时优先猜基本牌（杀、闪、桃、酒），残血关键目标可重点猜锦囊、装备争取三项全对。（来源：[1]）

### 其他要点

- 猜对1项即本次牌对其伤害+1，优先把加伤打在能命中的目标上；猜对2项摸两张牌，补到的牌先留防御牌（闪、桃、无懈可击），多余的再投入进攻。（来源：[1]）
- 三项全对后获得奸雄、行殇直到自己下个回合开始：本回合可主动卖血收取伤害牌，留意击杀角色并收走其全部牌；效果不延续到回合后，不要拖。（来源：[1]）
- 集火优先选敌方核心或脆皮武将；配合包养系队友保证有输出牌可打，配合拆迁系队友压低对方手牌后猜中率更高。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（曹婴）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 凌人**（曹婴）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 凌人**（曹婴）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 伏间**（曹婴）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caoying
```
