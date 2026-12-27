---
schema: 3
id: sunqian
name: 孙乾 / 界孙乾
status: auto-draft
sourceHash: fec522ec815b0dc20fcac8d339546a997cab38caa12adb4460e5693d08a5b900
---

# 孙乾 / 界孙乾（sunqian）

## 形态详情

- 技能组：孙乾（sunqian）、界孙乾（sunqian_jie）
- 定位：辅助 / 主动补牌
- 合并形态数：2
- 审校优先级：11（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`fec522ec815b`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孙乾（sunqian） | 3 / male / shu | `balance`、`balance_ext` | 辅助 / 主动补牌 | 谦雅、说盟 | auto-draft |
| 界孙乾（sunqian_jie） | 3 / male / shu | `brawl` | 辅助 / 主动补牌 | 谦雅、说盟 | auto-draft |

### 孙乾（sunqian）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：3 / male / shu
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：谦雅（`sunqian_qianya`）、说盟（`sunqian_shuomeng`）

### 界孙乾（sunqian_jie）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：界（基武将：孙乾（sunqian））
- 副标签：额外摸牌
- 技能：谦雅（`sunqian_jie_qianya`）、说盟（`sunqian_jie_shuomeng`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/sunqian.json`。

## 技能组与差异

### 谦雅（sunqian_qianya）

- 界孙乾（sunqian_jie） · `sunqian_jie_qianya`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为锦囊牌的目标后，你可以将若干张手牌交给一名其他角色。每阶段限一次，若你以此法交给了一名角色所有手牌或交给其他角色的手牌数大于等于你的体力值，则你可以摸一张牌。
  - 引用：实现 12 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/game-actions/respond.ts`×2、`src/engine/activation-preselect.ts`×1 等 10 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 18 处（`checks/engine/_checks-skills-3b.ts`×6、`checks/engine/_checks-sunqian.ts`×4、`checks/engine/_skill-confirm-policy.ts`×3 等 7 个文件）；登记：否
- 孙乾（sunqian） · `sunqian_qianya`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为【杀】或锦囊牌的目标后，你可以将若干张牌交给一名其他角色。每阶段限一次，若你以此法交给了一名角色所有手牌或交给其他角色的手牌数大于等于你的体力值，则你可以摸一张牌。
  - 引用：实现 12 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/game-actions/respond.ts`×2、`src/engine/activation-preselect.ts`×1 等 10 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 16 处（`checks/engine/_checks-skills-3b.ts`×6、`checks/engine/_checks-sunqian.ts`×4、`checks/engine/_skill-confirm-policy.ts`×3 等 6 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 说盟（sunqian_shuomeng）

- 界孙乾（sunqian_jie） · `sunqian_jie_shuomeng`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每个阶段结束时，如果你本阶段失去至少2张牌，你可以与一名其他角色拼点。若你赢，视为你使用【无中生有】；若你没赢，视为其对你使用【过河拆桥】。
  - 引用：实现 5 处（`src/engine/shuomeng.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-simple.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-sunqian.ts`×6、`checks/engine/_checks-dingfeng-jie.ts`×2、`checks/engine/_checks-skills-1.ts`×1 等 4 个文件）；登记：否
- 孙乾（sunqian） · `sunqian_shuomeng`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每个阶段结束时，如果你本阶段失去至少2张牌，你可以与一名其他角色拼点。若你赢，视为你使用【无中生有】；若你没赢，视为其对你使用【过河拆桥】。
  - 引用：实现 5 处（`src/engine/shuomeng.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-simple.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-sunqian.ts`×6、`checks/engine/_checks-dingfeng-jie.ts`×2、`checks/engine/_skill-confirm-policy.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【谦雅】孙乾排位攻略——君子不妄动，动必有道!（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&tid=405067)
- [2] [三国杀孙乾-技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-detail-216.html)
- [3] [三国杀OL移动版新武将孙乾解析（站点：游侠网）](https://gl.ali213.net/html/2017-7/180807.html)

### 形态差异

- 标孙乾谦雅在成为【杀】或锦囊牌目标后均可交牌；界孙乾仅锦囊牌目标后可交牌；说盟两形态一致，交牌触发摸牌与拼点规则共用。（来源：[1]）

### 谦雅给牌目标

- 成为锦囊（界版）或杀/锦囊（标版）目标后，把若干张牌交给一名其他角色；交给队友补关键牌，别把防御牌全交光，自己至少留闪桃；交完所有手牌或交牌数不少于体力值时可摸一张牌。（来源：[1]）

### 谦雅使用时机

- 每阶段限一次；被过拆、顺手、乐不思蜀等指定目标时优先发动压敌方锦囊收益，手牌紧张时保留底牌，不要一次交空。（来源：[1]）

### 说盟转化优先级

- 每个阶段结束时，本阶段失去至少2张牌可与一名其他角色拼点；赢视为使用无中生有，输视为其对你使用过河拆桥；优先挑手牌少、大点牌少的目标，大点牌留作拼点素材。（来源：[1]）

### 谦雅

- 谦雅让自己在成为锦囊目标时可以交给队友牌；发动说盟拼点可干扰敌人留牌，无论输赢都能触发谦雅借牌提高收益或减少损失。（来源：[2]）

### 谦雅是双刃剑

- 被过拆、顺手指定后可交牌削弱敌方锦囊收益，但全部交出后自身防御能力骤降；交牌以支援队友为目标，不要为了凑摸牌条件把防御牌掏空。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孙乾、界孙乾）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 谦雅**（孙乾、界孙乾）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 谦雅**（孙乾、界孙乾）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 说盟**（孙乾、界孙乾）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **结算 · 说盟**（孙乾、界孙乾）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunqian
```
