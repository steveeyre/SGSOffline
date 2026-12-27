---
schema: 3
id: zhaoyun_shan
name: 闪赵云
status: auto-draft
sourceHash: 0624096bce27305e1c7b2756ddc74f60c018a928e5b87f4e79718951716fb8d5
---

# 闪赵云（zhaoyun_shan）

## 形态详情

- 技能组：闪赵云（zhaoyun_shan）
- 定位：回复
- 合并形态数：1
- 审校优先级：9（变体（闪））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：11 条操作逻辑
- 本文件源哈希：`0624096bce27`
- 同族其他技能组（技能组不同，不合并）：[赵云-竞 / SP赵云（zhaoyun_jing）](../generals/zhaoyun_jing&zhaoyun_sp.md)、[赵云（zhaoyun）](../generals/zhaoyun.md)、[势赵云（zhaoyun_shi）](../generals/zhaoyun_shi.md)、[界赵云（zhaoyun_jie）](../generals/zhaoyun_jie.md)、[神赵云（zhaoyun_shen）](../generals/zhaoyun_shen.md)、[谋赵云（zhaoyun_mou）](../generals/zhaoyun_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 闪赵云（zhaoyun_shan） | 4 / male / shu | `brawl` | 回复 | 龙临、镇胆 | auto-draft |

### 闪赵云（zhaoyun_shan）

- 定位：回复
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：闪（基武将：赵云（zhaoyun））
- 技能：龙临（`zhaoyun_shan_longlin`）、镇胆（`zhaoyun_shan_zhendan`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhaoyun_shan.json`。

## 技能组与差异

### 龙临（zhaoyun_shan_longlin）

- 闪赵云（zhaoyun_shan） · `zhaoyun_shan_longlin`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当其他角色于其出牌阶段内第一次使用【杀】指定目标后，你可以弃置一张牌，令此【杀】无效。若如此做，其可以视为对你使用一张【决斗】，然后当你以此法造成伤害后，其本阶段使用的下一张牌只能指定自己为目标。
  - 引用：实现 8 处（`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 7 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-core.ts`×1）；登记：否
- 文本一致性：一致

### 镇胆（zhaoyun_shan_zhendan）

- 闪赵云（zhaoyun_shan） · `zhaoyun_shan_zhendan`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：①你可以将一张非基本手牌当任意一张基本牌使用或打出（你本轮使用过的基本牌除外）；②当你受到伤害后，或每轮结束时，你摸X张牌，然后本轮此技能失效（X为本轮所有角色执行过的回合数且至多为5）。
  - 引用：实现 9 处（`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/game-actions/respond-tail.ts`×2、`src/engine/game-actions/damage-triggers.ts`×1 等 7 个文件）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_legal-check.ts`×1）；登记：是
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【闪赵云武将攻略】四血界秦宓？（站点：三国杀官方社区）](https://club.sanguosha.com/thread-1632626-1-1.html)
- [2] [闪赵云武将攻略 四血界秦宓（站点：九游）](https://www.9game.cn/sgs/11075811.html)
- [3] [镇胆慑威的“北伐之柱”—闪赵云（站点：九游）](https://www.9game.cn/sgs/11075850.html)
- [4] [排位攻略与实战数据解析——闪赵云（站点：小米游戏中心）](https://game.xiaomi.com/viewpoint/1624366642_1751524979939_13)

### 转化优先级

- 龙临只能无效其他角色在自己出牌阶段内首次使用的杀，回合外明策、苟得、跳过阶段的神速等时机无效；首杀不发动后，该角色后续再出杀就不能再触发龙临。（来源：[1]）

### 代价取舍

- 龙临可弃手牌或装备牌，由目标选择是否对你使用无色虚拟决斗；决斗若由闪赵云受伤则触发镇胆，若由目标受伤则触发龙临的出牌限制。（来源：[1]）

### 镇胆

- 你可以将一张非基本手牌当任意一张本轮你未使用过的基本牌使用或打出；当你受到伤害后或每轮结束时，摸X张牌，然后本轮此技能失效（X为本轮所有角色执行过的回合数，至多为5）。（来源：[1]）
- 镇胆可将非基本手牌当本轮未用过的基本牌使用或打出；受伤后或轮末按本轮回合数摸牌，本轮失效。（来源：[3]）
- 镇胆按本轮所有角色执行过的回合数摸牌（至多5张），是回合外防御与转化的补牌来源。（来源：[4]）

### 卖血安全线/补牌分配

- 镇胆摸牌在受伤后或轮末结算，本轮失效前可多次转化；受伤触发的补牌是卖血兜底，注意本轮已用过的基本牌不能再转化。（来源：[1]）

### 龙临

- 龙临触发顺序与同类指定目标后技能同时机，以当前回合角色为起点按逆时针序结算；仅能无效出牌阶段内的首杀。（来源：[2]）
- 龙临虚拟决斗为无色牌，可触发飞白、中流等相关技能；控制效果仅对当前出牌阶段有效，对额外出牌阶段、结束阶段无效。（来源：[2]）
- 龙临是闪赵云主要技能之一，具备打断其他武将出牌阶段第一张杀的能力；可邀请对面进行后续决斗，决斗取胜时起到出牌限制作用，有保核、打断关键杀的能力。（来源：[3]）
- 龙临未造成伤害时可稳定给闪赵云补牌；发动龙临后，使用杀的角色可选择是否视为对闪赵云使用一张决斗，若选择是则由闪赵云先出杀。（来源：[4]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪赵云）：桃与回复优先保证自己/核心队友不进斩杀线，注意手牌上限与溢出。
- **时机 · 龙临**（闪赵云）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 龙临**（闪赵云）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 龙临**（闪赵云）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **边界 · 龙临**（闪赵云）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 镇胆**（闪赵云）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhaoyun_shan
```
