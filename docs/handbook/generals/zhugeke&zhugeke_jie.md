---
schema: 3
id: zhugeke
name: 诸葛恪 / 界诸葛恪
status: auto-draft
sourceHash: 3ae367b6edbe5ceac2bd6d7c40803e873674735651d009072df0ac07409f44b8
guideCovers: ["形态差异","补牌分配·傲才","卖血安全线·黩武","发动时机·黩武"]
---

# 诸葛恪 / 界诸葛恪（zhugeke）

## 形态详情

- 技能组：诸葛恪（zhugeke）、界诸葛恪（zhugeke_jie）
- 定位：防御 / 肉盾；直伤 / 技能直伤
- 合并形态数：2
- 审校优先级：9（变体（界）；长文本技能：黩武）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：13 条操作逻辑
- 本文件源哈希：`3ae367b6edbe`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 诸葛恪（zhugeke） | 3 / male / wu | `balance_ext` | 防御 / 肉盾 | 傲才、黩武 | auto-draft |
| 界诸葛恪（zhugeke_jie） | 3 / male / wu | `brawl` | 直伤 / 技能直伤 | 傲才、黩武 | auto-draft |

### 诸葛恪（zhugeke）

- 变体关系：无
- 技能：傲才（`zhugeke_aocai`）、黩武（`zhugeke_duwu`）

### 界诸葛恪（zhugeke_jie）

- 变体关系：界（基武将：诸葛恪（zhugeke））
- 技能：傲才（`zhugeke_jie_aocai`）、黩武（`zhugeke_jie_duwu`）

## 技能组与差异

### 傲才（zhugeke_aocai）

- 诸葛恪（zhugeke） · `zhugeke_aocai`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你的回合外，每当你需要使用或打出一张基本牌时，你可以观看牌堆顶的两张牌，然后使用或打出其中一张。
  - 引用：实现 6 处（`src/engine/game-actions/dodge-response.ts`×3、`src/engine/ai-respond/dodge-or-aoe.ts`×1、`src/engine/game-actions/respond-batch.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_pending-coverage-check.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界诸葛恪（zhugeke_jie） · `zhugeke_jie_aocai`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你的回合外，每当你需要使用或打出一张基本牌时，你可以观看牌堆顶的两张牌（若你没有手牌，则改为四张牌），然后使用或打出其中一张。
  - 引用：实现 8 处（`src/engine/game-actions/dodge-response.ts`×4、`src/engine/hand-tendency.ts`×2、`src/engine/ai-respond/dodge-or-aoe.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_pending-coverage-check.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

### 黩武（zhugeke_duwu）

- 诸葛恪（zhugeke） · `zhugeke_duwu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以弃置X张牌，对你攻击范围内的一名其他角色造成1点伤害（X为其体力值）；若其因此进入濒死，结算后你失去1点体力且本阶段此技能失效。
  - 引用：实现 8 处（`src/engine/general-meta.ts`×4、`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/hand-tendency.ts`×1 等 4 个文件）；AI 3 处（`src/engine/local-ai.ts`×2、`src/engine/local-ai-play.ts`×1）；检查 19 处（`checks/engine/_checks-ai-b.ts`×10、`checks/engine/_legal-check.ts`×5、`checks/engine/_checks-skills-4.ts`×2 等 4 个文件）；登记：是
- 文本一致性：一致

### 黩武（zhugeke_jie_duwu）

- 界诸葛恪（zhugeke_jie） · `zhugeke_jie_duwu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以选择你攻击范围内的一名其他角色并弃置X张牌（X为该角色的体力值），然后对其造成1点伤害。若其因受到此伤害而进入濒死状态，则当此濒死结算结束后，若其存活，你失去1点体力，此技能于此回合内无效。
  - 引用：实现 8 处（`src/engine/general-meta.ts`×4、`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/hand-tendency.ts`×1 等 4 个文件）；AI 4 处（`src/engine/local-ai-play.ts`×2、`src/engine/local-ai.ts`×2）；检查 5 处（`checks/engine/_checks-skills-4.ts`×3、`checks/modes/_checks-oddity.ts`×2）；登记：是
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [诸葛恪黩武牌序与傲才记牌攻略（站点：三国杀十周年）](https://sanguosha.youxi.com/211282862/211290420/211384679.html)
- [2] [兴家赤族小土豪武将诸葛恪攻略（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=63445)
- [3] [诸葛恪新手玩法：黩武只是补刀技能（站点：开开心问答）](https://kaikaixin.cn/index.php/1883187411425578548.html)
- [4] [诸葛恪傲才黩武技能解析与血牛克制（站点：快资讯）](https://www.360kuai.com/pc/detail?check=fcb4910e70f6ed7a&url=http%3A%2F%2Fzm.news.so.com%2F27f9facd1347ee9279f45db71cdc08cf)
- [5] [十周年版本更新：诸葛恪平衡性调整公告（站点：三国杀官网）](https://www.sanguosha.com/news/20201117_9034_0816)

### 傲才

- 每当你于回合外需要使用或打出基本牌时，可以观看牌堆顶两张牌，然后使用或打出其中一张基本牌。（来源：[1]）
- **补牌分配**：抓住每次傲才机会看两张牌并记牌，了解牌堆剩余与对方手牌结构，辅助自己判断黩武目标；傲才看到的牌能用就用，别把关键基本牌漏在牌堆顶。（来源：[1]）
- 傲才看牌堆顶两张；记牌后判断对方手牌与血线，减少无效黩武。（来源：[2]）
- 诸葛恪吃距离，需要一把武器；傲才不要放过任何一次机会，看两张并记牌。（来源：[3]）
- 傲才在需要使用【杀】【闪】【桃】【酒】时先看牌堆顶两张，有就直接用出；面对兀突骨、董卓、华雄这类血牛时黩武弃牌量太高，十分吃力。（来源：[4]）
- 与能控顶的队友配合时傲才收益更高；回合外留意牌堆顶基本牌储备。（来源：[4]）
- 界版傲才：回合外需要使用或打出基本牌时观看牌堆顶两张牌，若没有手牌则改为四张，可使用或打出其中的基本牌。（来源：[5]）

### 黩武

- 出牌阶段，选择攻击范围内一名其他角色并弃置 X 张牌（X 为该角色当前体力值），对其造成 1 点伤害；若其因此进入濒死状态，濒死结算结束后你失去 1 点体力，且此技能失效直到回合结束。（来源：[1]）
- **发动时机**：黩武本质是补刀技能，先用实体【杀】【决斗】把对面砸到残血，再用黩武收人头；避免直接黩武到对方濒死求桃造成自己掉血。（来源：[1]）
- **卖血安全线**：2 血角色 2 牌换 1 血不亏；1 血目标先【杀】后黩武；4 血及以上血牛基本不考虑黩武。满血不要丢白银狮子去黩武，残血丢白银狮子黩武效率最高；对方握明桃、自己状态差时不要强行砸。（来源：[1]）
- 先用足够手牌把对面两血的砸一遍，留一张杀打出方天三杀，最后再用方天黩武补刀一血；黩武造成濒死求桃后本回合无法继续砸人。（来源：[2]）
- 对方 3 血且防御牌多时用 3 牌黩武；牌不多就先用手上输出牌，决斗+1 杀扣 1 血比 3 牌砸人省牌；2 血可无脑黩武；1 血先杀后黩武，自己状态不好、对方有明桃时不要砸。（来源：[3]）
- 界版黩武：弃置等同于目标体力值的牌造成 1 点伤害；目标因此进入濒死并被救回后，自己失去 1 点体力且本回合黩武失效。（来源：[5]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（诸葛恪）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 傲才**（诸葛恪、界诸葛恪）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 黩武**（诸葛恪、界诸葛恪）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 黩武**（诸葛恪、界诸葛恪）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 黩武**（诸葛恪、界诸葛恪）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **目标 · 黩武**（诸葛恪、界诸葛恪）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **定位**（界诸葛恪）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **边界 · 黩武**（界诸葛恪）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugeke
```
