---
schema: 3
id: dongyun
name: 董允
status: auto-draft
sourceHash: d7ddfce147533bae2d111872e72b31310f62e2160c4f31ac5633ed937c2c41f4
---

# 董允（dongyun）

## 形态详情

- 技能组：董允（dongyun）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：4
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`d7ddfce14753`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 董允（dongyun） | 3 / male / shu | `brawl` | 防御 / 团队保护 | 秉正、舍宴 | auto-draft |

### 董允（dongyun）

- 定位：防御 / 团队保护
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：秉正（`dongyun_bingzheng`）、舍宴（`dongyun_sheyan`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/dongyun.json`。

## 技能组与差异

### 秉正（dongyun_bingzheng）

- 董允（dongyun） · `dongyun_bingzheng`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段结束时，你可以选择一名手牌数不等于体力值的角色并选择一项：1.令其弃置一张手牌；2.令其摸一张牌。然后若该角色的手牌数等于体力值，你摸一张牌，且可以交给其一张牌。
  - 引用：实现 7 处（`src/engine/game-actions/skill-use.ts`×5、`src/engine/game-actions/options.ts`×2）；AI 10 处（`src/engine/local-ai-play.ts`×8、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-ai-b.ts`×5、`checks/engine/_checks-spec-optional-50.ts`×1）；登记：否
- 文本一致性：一致

### 舍宴（dongyun_sheyan）

- 董允（dongyun） · `dongyun_sheyan`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为普通锦囊牌的目标时，你可以选择一名不为此牌唯一目标的角色，若其为此牌的目标，则此牌对其无效，否则其成为此牌的目标。
  - 引用：实现 8 处（`src/engine/game-actions/card-play-tricks.ts`×4、`src/engine/game-actions/respond-batch.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×2）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-otherwise.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [董允技能攻略详情（站点：九游）](https://a.9game.cn/sgs/11347642.html)
- [2] [董允秉正、舍宴使用心得（站点：搜狐）](https://www.sohu.com/a/229355096_119742)

### 秉正

- 秉正发动时机为出牌阶段结束时（不是结束阶段）；选一名手牌数不等于体力值的角色，手牌少于体力令其摸一张牌，手牌多于体力可令其弃一张手牌。（来源：[1]）
- 秉正是细水长流的牌差技能，只要董允存活我方每轮都能无代价拿收益，不必刻意攒爆发。（来源：[2]）

### 其他要点

- 结算后若该角色手牌数等于体力值，你摸一张牌且可以交给其一张牌；优先把手牌与体力持平的队友选为目标，完成补牌循环。（来源：[1]）
- 让敌人弃牌的主动权在对方手里，他可弃废牌；通常给队友补牌收益更高，只有残血手牌少的敌人值得下其牌。（来源：[1]）
- 交给目标的牌可以用手牌或装备区的牌；自己先留一张防御牌，多余牌再交出。（来源：[1]）

### 舍宴在自己成为普通锦囊目标时可调整目标

- AOE 时可把敌方核心拖成目标、或把己方关键移出目标；自己开的 AOE 不能用舍宴保队友。（来源：[2]）

### 舍宴

- 面对桃园结义、五谷丰登这类双方都受益的锦囊，舍宴能威慑对方，不让关键人物吃到牌。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（董允）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 秉正**（董允）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 秉正**（董允）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 舍宴**（董允）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **边界 · 舍宴**（董允）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dongyun
```
