---
schema: 3
id: caiwenji_sp
name: SP蔡文姬
status: auto-draft
sourceHash: 96787b8ef60a7fffb0b60383644a185e7137655e086d33b8403cc8749854d6b6
guideCovers: ["转化优先级·陈情","代价取舍·陈情"]
---

# SP蔡文姬（caiwenji_sp）

## 形态详情

- 技能组：SP蔡文姬（caiwenji_sp）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：13（变体（SP））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：11 条操作逻辑
- 本文件源哈希：`96787b8ef60a`
- 同族其他技能组（技能组不同，不合并）：[界蔡文姬（caiwenji_jie）](../generals/caiwenji_jie.md)

- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：陈情（`caiwenji_sp_chenqing`）、默识（`caiwenji_sp_moshi`）、玲珑（`caiwenji_sp_linglong`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 玲珑**：「玲珑」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **发动时机 · 玲珑**：「玲珑」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 陈情（caiwenji_sp_chenqing）

- SP蔡文姬（caiwenji_sp） · `caiwenji_sp_chenqing`（被动技（passive）；濒死时（on_dying））
  - 权威描述：每轮限一次，当一名角色进入濒死状态时，你可以令另一名其他角色摸四张牌并弃置四张牌。若其以此法弃置的牌花色均不相同，其视为对前者使用一张【桃】。
  - 引用：实现 7 处（`src/engine/game-actions/responses/slash.ts`×3、`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/activation-preselect.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-brawl-offense-1.ts`×5、`checks/engine/_checks-skills-15.ts`×3、`checks/engine/_checks-spec-optional-36.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

### 默识（caiwenji_sp_moshi）

- SP蔡文姬（caiwenji_sp） · `caiwenji_sp_moshi`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：弃牌阶段开始时，你可以将一张牌当你本回合出牌阶段内使用过的第一张基本牌或普通锦囊牌使用，然后你可以将一张牌当你本回合出牌阶段内使用过的第二张基本牌或普通锦囊牌使用。
  - 引用：实现 8 处（`src/engine/game-actions/responses/slash.ts`×4、`src/engine/turn-discard-phase.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-brawl-offense-1.ts`×3、`checks/engine/_checks-skills-4.ts`×3、`checks/engine/_checks-spec-optional-42.ts`×2）；登记：否
- 文本一致性：一致

### 玲珑（caiwenji_sp_linglong）

- SP蔡文姬（caiwenji_sp） · `caiwenji_sp_linglong`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以交给一名其他角色一张牌，令其选择一项：1.令你回复1点体力；2.令你摸两张牌。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/caiwenji-sp-skills.ts`×1）；AI 6 处（`src/engine/ai-play-skill-offers.ts`×4、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-4.ts`×4）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [SP蔡文姬详解：陈情与默识牌序（站点：三国杀移动版官网）](https://www.sanguosha.cn/guide-info-2.html)
- [2] [SP蔡文姬技能分析与实战操作：陈情过牌与默识双刀（站点：三国杀十周年）](http://sanguosha.game.360.cn/211282862/211290420/211384633.html)

### 陈情

- 陈情（每轮限一次）：当一名角色进入濒死状态时（包括自己），可令另一名其他角色摸四张牌并弃四张；若其以此法弃置的四张花色各不相同，其视为对濒死者使用一张【桃】。（来源：[1]）
- 陈情不是稳定桃：救人前先看被选队友的手牌花色，优先选手牌多且花色分散的队友；队友平时尽量保留不同花色的【闪】【桃】提高救回概率。（来源：[1]）
- 陈情选人优先顺序：能利用摸牌/弃牌的队友（孙尚香、步骘、诸葛瑾、凌统、邓艾、界夏侯惇等）＞手牌多且花色分散的队友＞已受伤有白银狮子的队友；不要给手牌空的敌人。（来源：[1]）
- 每轮限一次：优势时不要为小场面随便交掉，留给核心队友濒死或需要大过牌的关键回合；敌人濒死时若队友安全，也可对队友发动陈情当四牌制衡，但别在强敌将起时浪费。（来源：[1]）
- 陈情至少是四牌制衡：即使救不回濒死者，也可以给队友换四张牌；若队友弃出的四张花色齐全，就额外视为对濒死者使用【桃】。（来源：[2]）
- 敌方角色濒死时也可以发动陈情：只要己方没有立即被击杀的风险，就让手牌最多的队友摸四弃四，相当于回合外大过牌。（来源：[2]）
- 陈情与诸葛瑾、孙尚香、SP孙尚香、凌统、界夏侯惇等有额外收益；配合这些队友时优先选他们，能把摸四弃四的收益再放大。（来源：[2]）

### 默识

- 默识（结束阶段）：依次将一张手牌当本回合出牌阶段使用的第一张、第二张基本牌或普通锦囊牌使用；牌序决定收益，把最想复制的牌安排在出牌阶段第一、第二张。（来源：[1]）
- 默识优先复制【无中生有】【顺手牵羊】等高效牌；复制的【杀】属性与之前使用的杀一致，颜色按默识牌本身颜色（可用红牌当杀破仁王盾）。（来源：[1]）
- 酒杀牌序：手里有【酒】时，出牌阶段先出【杀】再喝酒，把【酒】留作第二张；结束阶段默识第一张【杀】，就能打出两张杀且其中一张带酒加成。（来源：[1]）
- 默识在结束阶段消耗手牌会降低回合外防御：自己残血或缺【闪】【桃】时少复制或只复制关键牌，不要为了双杀把防御牌打空。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP蔡文姬）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 陈情**（SP蔡文姬）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 陈情**（SP蔡文姬）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 陈情**（SP蔡文姬）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 陈情**（SP蔡文姬）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 陈情**（SP蔡文姬）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **回复 · 陈情**（SP蔡文姬）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 默识**（SP蔡文姬）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 玲珑**（SP蔡文姬）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 玲珑**（SP蔡文姬）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **回复 · 玲珑**（SP蔡文姬）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caiwenji_sp
```
