---
schema: 3
id: sunluban_jie
name: 界孙鲁班
status: auto-draft
sourceHash: c628ff93069d89c3495dd8e0f8a5942bcc8e676e45e133250ba8f74a63fef95c
---

# 界孙鲁班（sunluban_jie）

## 形态详情

- 技能组：界孙鲁班（sunluban_jie）
- 定位：控制 / 限制出牌
- 合并形态数：1
- 审校优先级：7（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`c628ff93069d`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界孙鲁班（sunluban_jie） | 3 / female / wu | `brawl` | 控制 / 限制出牌 | 谮毁、骄矜 | auto-draft |

### 界孙鲁班（sunluban_jie）

- 定位：控制 / 限制出牌
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：谮毁（`sunluban_jie_zengling`）、骄矜（`sunluban_jie_jiaojin`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/sunluban_jie.json`。

## 技能组与差异

### 谮毁（sunluban_zengling）

- 界孙鲁班（sunluban_jie） · `sunluban_jie_zengling`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：出牌阶段，当你使用【杀】或黑色普通锦囊牌指定唯一目标时，你可令另一名角色选择一项：1.交给你一张牌，然后代替你成为此牌的使用者；2.也成为此牌的目标（然后此技能本回合失效）。
  - 引用：实现 1 处（`src/engine/game-actions/sunluban-jie-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/repo/_media-check.ts`×2、`checks/engine/_checks-sunluban-jie.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 骄矜（sunluban_jiaojin）

- 界孙鲁班（sunluban_jie） · `sunluban_jie_jiaojin`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为男性角色使用【杀】或普通锦囊牌的目标后，你可以弃置一张装备牌，然后此牌对你无效并获得此牌。
  - 引用：实现 2 处（`src/engine/game-actions/sunluban-jie-skills.ts`×2）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-sunluban-jie.ts`×3、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [孙鲁班各版本技能条目：谮毁骄矜（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E5%AD%99%E9%B2%81%E7%8F%AD)

### 谮毁

- 出牌阶段，使用【杀】或黑色普通锦囊牌指定唯一目标时，可令另一名角色选择一项：1.交给你一张牌，然后代替你成为此牌的使用者；2.也成为此牌的目标（本回合此技能失效）。（来源：[1]）

### 给牌目标

- 选项 1 拿牌并转移使用者，可顺带触发对方武将的对应技能；选项 2 把额外目标拉进来；黑色普通锦囊优先谮毁压敌方核心，顺拆等有距离要求的牌只能谮毁距离内的角色。（来源：[1]）

### 骄矜

- 成为男性角色使用【杀】或普通锦囊牌的目标后，可弃置一张装备牌，此牌对你无效并获得此牌。（来源：[1]）

### 代价取舍

- 保持至少一件装备在手，触发骄矜才有牌可弃；拿到的伤害牌按需保留，别把防具、坐骑垫光导致回合外无防御。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界孙鲁班）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 谮毁**（界孙鲁班）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 谮毁**（界孙鲁班）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 骄矜**（界孙鲁班）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 骄矜**（界孙鲁班）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **边界 · 骄矜**（界孙鲁班）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunluban_jie
```
