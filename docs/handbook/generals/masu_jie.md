---
schema: 3
id: masu_jie
name: 界马谡
status: auto-draft
sourceHash: ad894458372b2dc9622093fad57a93ce9d4a24fa25a163e80feb808e0f2c714b
---

# 界马谡（masu_jie）

## 形态详情

- 技能组：界马谡（masu_jie）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`ad894458372b`
- 同族其他技能组（技能组不同，不合并）：[谋马谡（masu_mou）](../generals/masu_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界马谡（masu_jie） | 3 / male / shu | `brawl` | 直伤 / 技能直伤 | 散谣、制蛮 | auto-draft |

### 界马谡（masu_jie）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：散谣（`masu_sanyao`）、制蛮（`masu_zhiman`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/masu_jie.json`。

## 技能组与差异

### 散谣（masu_sanyao）

- 界马谡（masu_jie） · `masu_sanyao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置若干张牌，对等量名除你以外全场体力值最大的角色各造成1点伤害。
  - 引用：实现 5 处（`src/engine/game-actions/skill-use.ts`×4、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/ai-play-skill-offers.ts`×4、`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-skills-4b.ts`×6、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/repo/_selectors-check.ts`×2）；登记：否
- 文本一致性：一致

### 制蛮（masu_zhiman）

- 界马谡（masu_jie） · `masu_zhiman`（被动技（passive）；on_damage_dealt）
  - 权威描述：当你对其他角色造成伤害时，你可以防止此伤害，然后获得其区域里的一张牌。
  - 引用：实现 6 处（`src/engine/game-actions/masu-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-spec-optional-24.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀:马谡 武将词条（散谣/制蛮）（站点：萌娘百科）](https://mzh.moegirl.tw/%E4%B8%89%E5%9B%BD%E6%9D%80:%E9%A9%AC%E8%B0%A1)
- [2] [蜀中无大将，尽出诸葛亮？那些你不知道的蜀国猛男们（站点：腾讯新闻）](https://new.qq.com/rain/a/20210406A01AMI00)

### 散谣发动时机

- 出牌阶段限一次，弃任意张牌，对等量名除你以外全场体力值最大的角色各造成1点伤害；无距离强制扣血，优先打血量大的核心或准备卖血的敌人。（来源：[1]）

### 散谣代价取舍

- 弃牌数量等于受伤目标数；目标越多弃牌越多，残局只打一血大目标时弃一张即可；别把关键手牌或防御牌当素材弃掉。（来源：[1]）

### 制蛮配合散谣相当于无距离顺手牵羊

- 造成伤害时可防止此伤害，获得其区域里一张牌，优先拿敌方武器、防具。（来源：[1]）

### 散谣

- 散谣强制扣血不需要出杀、断距离，克制需要出牌发动技能的武将；开场与残局场上血量差明显时最容易选中目标，优先压敌方大血线核心。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界马谡）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 散谣**（界马谡）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 散谣**（界马谡）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 散谣**（界马谡）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 制蛮**（界马谡）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。
- **边界 · 制蛮**（界马谡）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=masu_jie
```
