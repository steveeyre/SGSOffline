---
schema: 3
id: liuqi
name: 刘琦
status: auto-draft
sourceHash: cb69cd3d85e2dda8637f892394bd1ace62543a4a3745252b318f6b48149e3fff
guideCovers: ["给牌目标·问计","补牌分配·屯江"]
---

# 刘琦（liuqi）

## 形态详情

- 技能组：刘琦（liuqi）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`cb69cd3d85e2`
- 同族其他技能组（技能组不同，不合并）：[SP刘琦（liuqi_sp）](../generals/liuqi_sp.md)

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：问计（`liuqi_wenji`）、屯江（`liuqi_tunjiang`）
- 审校状态：auto-draft

## 技能组与差异

### 问计（liuqi_wenji）

- 刘琦（liuqi） · `liuqi_wenji`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以令一名其他角色交给你一张牌，然后你本回合使用与此牌类别相同的牌不能被其他角色响应。
  - 引用：实现 4 处（`src/engine/game-actions/liuqi-skills.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-liuqi.ts`×3、`checks/engine/_checks-preselect-four.ts`×1）；登记：否
- 文本一致性：一致

### 屯江（liuqi_tunjiang）

- 刘琦（liuqi） · `liuqi_tunjiang`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，若你本回合未造成过伤害，你可以摸X张牌（X为全场势力数）。
  - 引用：实现 4 处（`src/engine/game-actions/liuqi-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-x-builtins.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-liuqi.ts`×3、`checks/engine/_checks-brawl-offense-78.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [攻略 | 刘琦怎么玩？身份局大神手把手教你（站点：搜狐）](https://www.sohu.com/a/249434253_535159)
- [2] [【刘琦攻略】姓唐的！你要船还是要我？好！你不走我走！（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&action=printable&tid=389465)
- [3] [三国杀刘琦-技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/hero-detail-256.html)

### 问计

- 问计在出牌阶段开始时发动：令一名其他角色交给你一张牌；对队友发动时让其配合给需要的装备或关键锦囊，对敌人发动相当于无距离顺一张；拿到牌后先记录该牌类别，本回合使用同类别牌不能被其他角色响应。（来源：[1]）
- 问计可配合孙尚香、凌统等让队友交装备触发其技能，也可配合姜维、邓艾、鲁肃等触发觉醒或好施；双赢局面才动队友，否则优先偷敌人关键牌。（来源：[1]）
- 问计得到的牌其他角色不能响应：可让队友给自己发挥关键作用的牌，也可仅用来抢夺敌人的牌；适当保持低调触发屯江，保证回合外防御并积蓄下回合爆发用牌。（来源：[3]）

### 屯江

- 屯江补牌分配：结束阶段若本回合未造成过伤害，摸全场势力数张牌；慢局以屯江过牌蓄爆为主，回合外留好闪桃。（来源：[1]）
- 若决定出牌打伤害就放弃屯江过牌，先算清本轮输出与蹲坑哪个收益更大；不要为了屯江无脑蹲坑错过斩杀机会。（来源：[1]）
- 屯江是换了时机的自守型过牌：回合内只发动问计、没对其他角色使用牌时仍满足触发条件；没有可用牌时靠屯江获得大闭月效果，再用问计创造回合内牌差。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（刘琦）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 问计**（刘琦）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 屯江**（刘琦）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liuqi
```
