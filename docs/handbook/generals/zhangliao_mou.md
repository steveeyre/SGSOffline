---
schema: 3
id: zhangliao_mou
name: 谋张辽
status: auto-draft
sourceHash: 2995fc14ec03220450b6537fbf2bf9c3111104fd1bb05ef265b90a8a9d9c8403
---

# 谋张辽（zhangliao_mou）

## 形态详情

- 技能组：谋张辽（zhangliao_mou）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：7（变体（谋））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：11 条操作逻辑
- 本文件源哈希：`2995fc14ec03`
- 同族其他技能组（技能组不同，不合并）：[张辽 / 界张辽（zhangliao）](../generals/zhangliao&zhangliao_jie.md)、[闪张辽（zhangliao_shan）](../generals/zhangliao_shan.md)、[神张辽（zhangliao_shen）](../generals/zhangliao_shen.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋张辽（zhangliao_mou） | 4 / male / wei | `brawl` | 控制 / 减少手牌 | 突袭、登锋 | auto-draft |

### 谋张辽（zhangliao_mou）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：谋（基武将：张辽（zhangliao））
- 技能：突袭（`zhangliao_mou_tuxi`）、登锋（`zhangliao_mou_dengfeng`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhangliao_mou.json`。

## 技能组与差异

### 突袭（zhangliao_mou_tuxi）

- 谋张辽（zhangliao_mou） · `zhangliao_mou_tuxi`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：你的回合内限两次，当你不因此技能获得牌后，你可以将其中任意若干牌置入弃牌堆，并获得至多 X 名其他角色各一张手牌（X 为你此次以此法置入弃牌堆的牌数），然后你可以依次选择是否重铸获得的牌。
  - 引用：实现 4 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/zhangliao-mou-skills.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-skills-5.ts`×6、`checks/engine/_checks-skills-17.ts`×2、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

### 登锋（zhangliao_mou_dengfeng）

- 谋张辽（zhangliao_mou） · `zhangliao_mou_dengfeng`（主动技（active）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可以选择一名其他角色并选择一项：1.选择其装备区里至多两张牌，令其获得之；2.你从牌堆中获得一张【杀】。背水：失去 1 点体力。
  - 引用：实现 4 处（`src/engine/turn-start-phase.ts`×2、`src/engine/game-actions/zhangliao-mou-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-skills-5.ts`×6、`checks/engine/_checks-spec-optional-23.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [谋张辽逍遥津战神强度评析（站点：手机网易网）](https://www.163.com/dy/article/KMD8VRFF0546I6UX.html)
- [2] [谋张辽突袭与登锋打法拆解（站点：今日头条）](http://m.toutiao.com/group/7609662597705286184/)
- [3] [谋张辽单挑机制与背血突袭要点（站点：哔哩哔哩专栏）](https://www.bilibili.com/read/mobile?id=41871528&opus_fallback=1)
- [4] [谋张辽技能介绍（站点：3DM手机频道）](https://shouyou.3dmgame.com/gl/573321.html)

### 突袭

- 回合内限两次，当你不因此技能获得牌后，可以将其中任意若干牌置入弃牌堆，并获得至多 X 名其他角色各一张手牌（X 为此次以此法置入弃牌堆的牌数），然后可以依次选择是否重铸获得的牌。（来源：[1]）
- 突袭只能从当次获得的牌里选牌弃置；摸两张以上牌时可以全丢，但丢再多也只偷对应数量名角色各一张牌。（来源：[2]）
- 登锋背水可在卸掉对方装备的同时让突袭多触发一次，但代价是崩血；条件允许时留一张无中/铁索/五谷/顺手在手，避免背水后断牌。（来源：[3]）
- 突袭弃牌数决定能偷几名角色各一张手牌；优先拿手牌少、防御薄的敌方目标。（来源：[4]）

### 突袭发动时机在回合内获得牌时

- 摸牌、顺手、五谷拿牌等都算获得牌；摸到乐、无中等高质量锦囊时不必硬丢牌偷牌，用废牌换偷牌即可。（来源：[1]）

### 登锋

- 准备阶段，选择一名其他角色并选择一项：1.选择其装备区里至多两张牌，令其获得之；2.你从牌堆中获得一张【杀】。背水：失去 1 点体力。（来源：[1]）
- **发动时机**：准备阶段发动；选项 1 可以暂时卸掉敌方防具、+1 马集火，也可以下敌方 -1 马与武器保护队友；选项 2 补杀弥补输出不足。（来源：[1]）
- **卖血安全线**：背水要失去 1 点体力，残血或被压血线时优先选选项 1 或不发动；留无中、铁索、五谷、顺手等牌，避免背血突袭把自己打崩。（来源：[1]）
- 登锋选项 1 暂时回收敌方装备，让敌人武器暂时失效；选项 2 从牌堆摸一张杀，弥补手里缺杀的短板，按场况二选一。（来源：[2]）
- 登锋摸的杀从牌堆随机获得，不受控顶类技能影响；牌堆中没杀时再选摸杀选项会无事发生。（来源：[3]）

### 登锋准备阶段选一名其他角色

- 选项 1 回收其装备区牌，选项 2 摸一张杀；背水失去 1 点体力。（来源：[4]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋张辽）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 突袭**（谋张辽）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **时机 · 登锋**（谋张辽）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangliao_mou
```
