---
schema: 3
id: zhurong_mou
name: 谋祝融
status: auto-draft
sourceHash: 0af9ab199d332daf057df3d4ff1de84271ff53c367cf22a4ab66b61dde1a87b9
guideCovers: ["发动时机·刃掣","代价取舍·刃掣","转化优先级·牙镰"]
---

# 谋祝融（zhurong_mou）

## 形态详情

- 技能组：谋祝融（zhurong_mou）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：9 条操作逻辑
- 本文件源哈希：`0af9ab199d33`
- 同族其他技能组（技能组不同，不合并）：[SP祝融（zhurong_sp）](../generals/zhurong_sp.md)、[界祝融（zhurong_jie）](../generals/zhurong_jie.md)

- 体力/性别/势力：4 / female / qun
- 将池：`brawl`
- 变体关系：谋（未找到同名基武将，按独立卡处理）
- 技能：刃掣（`zhurong_mou_renche`）、牙镰（`zhurong_mou_yalian`）
- 审校状态：auto-draft

## 技能组与差异

### 刃掣（zhurong_mou_renche）

- 谋祝融（zhurong_mou） · `zhurong_mou_renche`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限X次，你可弃置X张牌并令至多X名其他角色各弃置一张牌（X为本回合弃牌堆中【杀】的数量且至少为1）。每有角色因此弃置牌不为【杀】，你便摸一张牌。
  - 引用：实现 3 处（`src/engine/game-actions/wangyun-zu-skills.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-zero-assert.ts`×5、`checks/repo/_selectors-check.ts`×2、`checks/engine/_checks-ai-strategy-e.ts`×1 等 4 个文件）；登记：是
- 文本一致性：一致

### 牙镰（zhurong_mou_yalian）

- 谋祝融（zhurong_mou） · `zhurong_mou_yalian`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每阶段结束时，若你此阶段失去过【杀】（不因使用），你可以视为对任意名手牌数小于等于X的角色使用一张火【杀】（X为本回合弃牌堆中【杀】的数量且至少为1）。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/wangyun-zu-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-offense-86.ts`×2、`checks/engine/_checks-skills-4b.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 2 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【新武将评测】谋祝融攻略（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?authorid=2081196&mobile=no&mod=viewthread&tid=2309117)
- [2] [谋祝融技能浅析丨退化版长标，有点用处但不多（站点：小米游戏中心）](https://game.xiaomi.com/viewpoint/1624366642_1783066111047_13)
- [3] [排位赛复盘思路集——谋祝融的破局（站点：三国杀官方社区）](https://club.sanguosha.com/thread-2515040-1-1.html)

### 刃掣

- **发动时机**：刃掣是回合内主要操作手段，具备破坏敌方手牌和给自己过牌的双向能力；轮到自己回合时手牌最好至少有两张杀的持有量，开局先出真杀抬高弃牌堆杀数以增加发动次数。（来源：[1]）
- **转化优先级**：牙镰不限于自己回合配合刃掣；场上决斗、南蛮入侵或自己弃牌、失去杀后，都可对手牌数不大于弃牌堆杀数的角色打出视为使用的火杀，无距离限制。（来源：[1]）
- 刃掣触发时机为出牌阶段；技能可发动前提是当前发动次数小于X；弃牌堆中杀的数量从0到1不能增加技能中X次数，先出真杀才能提高发动次数上限。（来源：[2]）
- 回合外失去过杀时，X取决于当前回合之内进入弃牌堆的杀的数量；刃掣弃牌优先弃非杀牌换取摸牌，保留杀牌用于抬高X与牙镰条件。（来源：[2]）
- 看到黑杀要想到转决斗，以此提高弃牌堆杀的数量，等于提高刃掣上限；谋祝融手牌特别重要，决斗可直接用来弃以追求最大过牌量。（来源：[3]）

### 牙镰

- 牙镰触发时机为每个阶段结束时（以出牌阶段、弃牌阶段为主，理论上也包括判定阶段）；视为使用的火杀无距离限制，目标手牌数需小于等于X。（来源：[2]）
- 牙镰在阶段结束时按手牌数筛目标，配合决斗、南蛮、弃牌失去的杀触发；手牌数不大于弃牌堆杀数的角色才会被视为火杀指定。（来源：[3]）

### 其他要点

- **代价取舍**：若祝融本身没有杀、弃牌方也没弃杀，容易只造成弃一摸二的尴尬场面；先判断敌我双方弃牌理解，宁可弃非杀牌换过牌，别把关键杀牌过早丢掉。（来源：[1]）
- 有酒时构思出牌阶段酒双杀；弃牌过程中留1张酒，多余的酒用来弃牌，不必考虑回合自保。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋祝融）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 刃掣**（谋祝融）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 刃掣**（谋祝融）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 牙镰**（谋祝融）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 牙镰**（谋祝融）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 牙镰**（谋祝融）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhurong_mou
```
