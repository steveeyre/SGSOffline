---
schema: 3
id: zhangxiu_mou
name: 谋张绣
status: auto-draft
sourceHash: 8ecec23aef8f52a2929b1c7944b8f645b46bbd419728a3989d63872507370523
guideCovers: ["给牌目标·附袭","转化优先级·附袭","给牌目标·豪义"]
---

# 谋张绣（zhangxiu_mou）

## 形态详情

- 技能组：谋张绣（zhangxiu_mou）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`8ecec23aef8f`
- 同族其他技能组（技能组不同，不合并）：[张绣（zhangxiu）](../generals/zhangxiu.md)

- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：谋（基武将：张绣（zhangxiu））
- 技能：附袭（`mouzhangxiu_fuxi`）、豪义（`mouzhangxiu_haoyi`）
- 审校状态：auto-draft

## 技能组与差异

### 附袭（mouzhangxiu_fuxi）

- 谋张绣（zhangxiu_mou） · `mouzhangxiu_fuxi`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：其他角色的出牌阶段开始时，若其手牌数为全场最多，你可以选择一项：1.交给其一张牌，然后你摸两张牌；2.弃置其一张牌，然后你视为对其使用一张【杀】。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-brawl-offense-13.ts`×2、`checks/engine/_checks-brawl-offense-41.ts`×2、`checks/engine/_checks-brawl-state.ts`×2）；登记：否
- 文本一致性：一致

### 豪义（mouzhangxiu_haoyi）

- 谋张绣（zhangxiu_mou） · `mouzhangxiu_haoyi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以获得本回合进入弃牌堆的未造成伤害的伤害牌，然后你可以将这些牌分配给其他角色。
  - 引用：实现 4 处（`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/brawl-passive-new-skills.ts`×2）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-offense-13.ts`×2、`checks/engine/_checks-brawl-state.ts`×2、`checks/engine/_checks-brawl-offense-41.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【谋张绣限时体验】劫富济富，豪义无双（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=1568540)
- [2] [《三国杀:一将成名》谋张绣武将展示（附袭/豪义）（站点：三国杀:一将成名官网）](https://x.sanguosha.com/hero/1661.html)
- [3] [【三国杀十周年】创玩节 谋张绣同步首发（站点：虎牙直播）](https://blog.huya.com/news/45825)

### 附袭

- 附袭给牌目标：其他角色出牌阶段开始时，若其手牌数为全场最多，二选一：交给其一张牌然后你摸两张，或弃置其一张牌然后视为对其使用一张杀；手牌最多的是队友就走交牌摸二，是敌人就走弃牌贴杀，按阵营分配选项。（来源：[1]）
- 附袭转化优先级：第二选项弃牌后直接视为对其出杀，无实体杀也能打；每轮可多次发动，是回合外压敌手牌和补刀的主要手段，挑手牌最多的目标收益最高。（来源：[1]）
- 附袭只在目标手牌全场最多时触发，留意每轮各角色手牌余量；豪义回收的是未造成伤害的伤害牌，大闭月式攒牌，结束阶段把多余伤害牌转给队友攒下一轮爆发。（来源：[2]）
- 附袭两个选项都接近三点技能收益：交牌换自摸两张是过牌，弃牌贴杀是回合外压制；前期均势破局时多用附袭打乱敌方手牌节奏，豪义负责回合内剩余伤害牌的再分配。（来源：[3]）

### 豪义

- 豪义给牌目标：结束阶段获得本回合进入弃牌堆且未造成伤害的伤害牌，可再分配给任意其他角色；收回来的废杀、决斗、火攻等优先补给需要输出的队友，自己留关键补刀牌。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋张绣）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 附袭**（谋张绣）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **代价 · 附袭**（谋张绣）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 附袭**（谋张绣）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 豪义**（谋张绣）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangxiu_mou
```
