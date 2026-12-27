---
schema: 3
id: zhangyi
name: 张翼
status: auto-draft
sourceHash: fdbe998b91f8f05be4dbdd061afec7a63307ab7db498665ada937409856bd21c
---

# 张翼（zhangyi）

## 形态详情

- 技能组：张翼（zhangyi）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：4
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`fdbe998b91f8`
- 同族其他技能组（技能组不同，不合并）：[SP张翼（zhangyi_sp）](../generals/zhangyi_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张翼（zhangyi） | 4 / male / shu | `brawl` | 菜刀 / 多刀 | 暮锐、鏖刃 | auto-draft |

### 张翼（zhangyi）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：暮锐（`zhangyi_murui`）、鏖刃（`zhangyi_aoren`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhangyi.json`。

## 技能组与差异

### 暮锐（zhangyi_murui）

- 张翼（zhangyi） · `zhangyi_murui`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可于以下时机使用一张牌：①每轮开始时；②有角色死亡的回合结束后；③你的回合开始时。若此牌造成了伤害，则你摸2张牌并删除对应选项。
  - 引用：实现 2 处（`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/zhangyi-skills.ts`×1）；AI 4 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-respond-targets.ts`×1、`src/engine/ai-skill-option.ts`×1 等 4 个文件）；检查 3 处（`checks/engine/_checks-xunshu-zu.ts`×2、`checks/modes/Roguelike/_checks-roguelike.ts`×1）；登记：否
- 文本一致性：一致

### 鏖刃（zhangyi_aoren）

- 张翼（zhangyi） · `zhangyi_aoren`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每轮限X次（X为“暮锐”中已删除选项数），你使用的基本牌结算后，可将之收回手牌。
  - 引用：实现 1 处（`src/engine/game-actions/zhangyi-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-xunshu-zu.ts`×1、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【武将张翼】乐1号位咯（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=1887924)
- [2] [元宵礼包!新武将!|2.14-2.21 神诸葛亮限定皮肤上线（站点：小米游戏中心）](https://game.xiaomi.com/viewpoint/173427280_1739441142030_16)
- [3] [【劳燕】0215十周年正式服上线新武将孙霸、张翼制图速递（站点：哔哩哔哩）](https://www.bilibili.com/opus/1034137234830262291)

### 暮锐发动时机

- 可在三个时机使用一张牌：每轮开始时、有角色死亡的回合结束后、自己回合开始时；回合外也能出牌，例如手牌有乐不思蜀可在每轮开始时直接贴向一号位，打回合外控制。（来源：[1]）

### 暮锐补牌分配

- 此牌造成伤害后摸两张牌并删除对应选项；成功造成伤害才解锁鏖刃的回收次数，优先把暮锐用在能稳定造成伤害的目标上，打出伤害后对应时机选项被删除，后续不能再在该时机出牌。（来源：[1]）

### 鏖刃配合

- 每轮限X次（X为暮锐已删除选项数），使用的基本牌结算后可收回手牌；一张桃多次吃、一张杀多用，用有限手牌打更多操作，先靠暮锐打出伤害攒够回收次数。（来源：[1]）

### 暮锐

- 暮锐三个时机分别覆盖轮初、死亡回合结束后、自己回合初；角色死亡后多出来的出牌时机用于补刀或贴控制牌，别错过回合外响应窗口。（来源：[2]）
- 暮锐造成伤害摸两张并删除选项；鏖刃回收基本牌的次数随已删除选项数增长，越早打出伤害的回合外牌，后续回合内可反复利用的基本牌越多。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张翼）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 暮锐**（张翼）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **时机 · 鏖刃**（张翼）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangyi
```
