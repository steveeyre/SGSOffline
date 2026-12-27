---
schema: 3
id: dingfeng
name: 丁奉 / 界丁奉
status: auto-draft
sourceHash: ec7f91dcdcdad7bcca47eb81dc3d20fc9f335a9c8d29728c1c175cf3a55810b0
---

# 丁奉 / 界丁奉（dingfeng）

## 形态详情

- 技能组：丁奉（dingfeng）、界丁奉（dingfeng_jie）
- 定位：菜刀 / 多刀
- 合并形态数：2
- 审校优先级：11（变体（界）；长文本技能：短兵）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`ec7f91dcdcda`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 丁奉（dingfeng） | 4 / male / wu | `balance_ext` | 菜刀 / 多刀 | 短兵、奋迅 | auto-draft |
| 界丁奉（dingfeng_jie） | 4 / male / wu | `brawl` | 菜刀 / 多刀 | 短兵、奋迅 | auto-draft |

### 丁奉（dingfeng）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / wu
- 将池：`balance_ext`
- 变体关系：无
- 技能：短兵（`dingfeng_duanbing`）、奋迅（`dingfeng_fenxun`）

### 界丁奉（dingfeng_jie）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：界（基武将：丁奉（dingfeng））
- 技能：短兵（`dingfeng_jie_duanbing`）、奋迅（`dingfeng_jie_fenxun`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/dingfeng.json`。

## 技能组与差异

### 短兵（dingfeng_duanbing）

- 丁奉（dingfeng） · `dingfeng_duanbing`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你使用【杀】时，可以额外选择一名距离为1的角色为目标；当你使用【杀】指定距离为1的角色为目标后，其需使用两张【闪】才能抵消。
  - 引用：实现 6 处（`src/engine/game-actions/card-play.ts`×3、`src/engine/general-meta.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 3 处（`src/engine/local-ai.ts`×2、`src/engine/local-ai-play-candidates.ts`×1）；检查 2 处（`checks/engine/_variant-text-data.ts`×1、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 界丁奉（dingfeng_jie） · `dingfeng_jie_duanbing`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你使用【杀】时，可以额外选择一名距离为1的角色为目标。当你使用【杀】指定距离为1的角色为目标后，其需使用两张【闪】才能抵消。当你使用牌结算后，若此牌目标与你本回合使用的上一张牌目标不完全相同，你可以对两张牌的重合目标各造成1点伤害。
  - 引用：实现 11 处（`src/engine/game-actions/card-play.ts`×5、`src/engine/general-meta.ts`×2、`src/engine/hand-tendency.ts`×2 等 5 个文件）；AI 5 处（`src/engine/local-ai.ts`×4、`src/engine/local-ai-play-candidates.ts`×1）；检查 7 处（`checks/engine/_checks-dingfeng-jie.ts`×4、`checks/engine/_variant-text-data.ts`×2、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

### 奋迅（dingfeng_fenxun）

- 丁奉（dingfeng） · `dingfeng_fenxun`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令你本回合计算与一名其他角色的距离视为1，然后直到此回合结束时，若你未对其造成过伤害，你弃置一张牌。
  - 引用：实现 3 处（`src/engine/game-actions/skill-use.ts`×3）；AI 4 处（`src/engine/local-ai-play.ts`×2、`src/engine/local-ai-play-candidates.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界丁奉（dingfeng_jie） · `dingfeng_jie_fenxun`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令你本回合计算与一名其他角色的距离视为1。
  - 引用：实现 6 处（`src/engine/game-actions/skill-use.ts`×6）；AI 10 处（`src/engine/local-ai-play.ts`×6、`src/engine/local-ai-play-candidates.ts`×2、`src/engine/local-ai.ts`×2）；检查 10 处（`checks/engine/_checks-phase-limit-95.ts`×4、`checks/engine/_checks-dingfeng-jie.ts`×3、`checks/engine/_variant-text-data.ts`×2 等 4 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [丁奉技能攻略（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&tid=1650361&extra=page%3D1&mobile=2)
- [2] [丁奉使用技巧（站点：九游）](https://www.9game.cn/sgs/11125215.html)

### 短兵

- 使用【杀】时可额外指定一名距离为1的角色；对距离为1的目标出杀，对方需两张【闪】才能抵消，身边有敌人时优先压双目标。（来源：[1]）
- 界丁奉奋迅无弃牌代价；短兵追加“前后两张牌重合目标各受1点伤害”，可有意让两张牌目标重叠打追加伤害，基丁奉没有这一追加效果。（来源：[1]）
- 有-1马后多名角色距离为1，不必开奋迅也能短兵双杀；奋迅留给距离够不到的远位核心。（来源：[2]）
- 奋迅只为短兵服务时优先选能双杀的目标；自身回合外无防御技，不要为多开技能打空手牌。（来源：[2]）

### 奋迅出牌阶段限一次

- 先对目标发动奋迅把本回合与其距离视为1，再出杀接短兵，实现一张杀压两个目标。（来源：[1]）

### 奋迅

- 奋迅也可拉近与被【乐不思蜀】/【兵粮寸断】队友的距离，方便顺手牵羊或解除判定。（来源：[1]）
- 基丁奉奋迅若回合结束时未对该目标造成伤害，需弃置一张牌；发动前先留好可弃的废牌，别弃掉本回合还要用的关键牌。（来源：[1]）

### 其他要点

- 配诸葛连弩时每张杀都压两个目标，多留杀；贯石斧、青釭剑、寒冰剑、丈八蛇矛都能提升输出。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（丁奉、界丁奉）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 短兵**（丁奉、界丁奉）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 短兵**（丁奉、界丁奉）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 奋迅**（丁奉、界丁奉）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 奋迅**（丁奉、界丁奉）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 奋迅**（丁奉）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 奋迅**（丁奉、界丁奉）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 奋迅**（丁奉、界丁奉）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dingfeng
```
