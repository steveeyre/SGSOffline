---
schema: 3
id: lvbu_shen
name: 神吕布
status: auto-draft
sourceHash: e4514656765027583cad8bdedffd8ef299bad97f55f967ccab518bb46677426e
---

# 神吕布（lvbu_shen）

## 形态详情

- 技能组：神吕布（lvbu_shen）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：17（变体（神）；长文本技能：无前）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：9 条操作逻辑
- 本文件源哈希：`e45146567650`
- 同族其他技能组（技能组不同，不合并）：[吕布 / 界吕布 / 吕布-竞（lvbu）](../generals/lvbu&lvbu_jie&lvbu_jing.md)、[谋吕布（lvbu_mou）](../generals/lvbu_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 神吕布（lvbu_shen） | 5 / male / qun | `brawl` | 菜刀 / 强中 | 狂暴、无谋、无前、神愤 | auto-draft |

### 神吕布（lvbu_shen）

- 定位：菜刀 / 强中
- 体力/性别/势力：5 / male / qun
- 将池：`brawl`
- 变体关系：神（基武将：吕布（lvbu））
- 技能：狂暴（`shenlvbu_kuangbao`）、无谋（`lvbu_shen_wumou`）、无前（`lvbu_shen_wuqian`）、神愤（`lvbu_shen_shenfen`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/lvbu_shen.json`。

## 技能组与差异

### 狂暴（shenlvbu_kuangbao）

- 神吕布（lvbu_shen） · `shenlvbu_kuangbao`（锁定技（locked）；on_game_start）
  - 权威描述：锁定技，①游戏开始时，你获得2个“暴怒”标记；②当你造成或受到1点伤害后，你获得1个“暴怒”标记。
  - 引用：实现 2 处（`src/engine/game-actions/lvbu-shen-skills.ts`×1、`src/engine/game-actions/zhugeliang-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-lvbu-shen.ts`×1）；登记：否
- 文本一致性：一致

### 无谋（lvbu_shen_wumou）

- 神吕布（lvbu_shen） · `lvbu_shen_wumou`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你的普通锦囊牌只能当作普通【杀】使用或者打出；你以此法使用的【杀】指定的目标数等同于转化前普通锦囊牌指定的目标。
  - 引用：实现 2 处（`src/engine/game-actions/card-play-tail.ts`×1、`src/engine/game-actions/lvbu-shen-skills.ts`×1）；AI 3 处（`src/engine/ai-respond-helpers.ts`×1、`src/engine/local-ai-play.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-lvbu-shen.ts`×1、`checks/engine/_import-guard-check.ts`×1）；登记：否
- 文本一致性：一致

### 无前（lvbu_shen_wuqian）

- 神吕布（lvbu_shen） · `lvbu_shen_wuqian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：①出牌阶段，你可以移去2个“暴怒”标记令一名角色防具牌失效且你获得技能“无双”，直至你下次使用伤害类卡牌未造成伤害；②你使用【杀】的次数+X（X为当前被“无双”的角色数）；③结束阶段，若你的手牌中没有伤害类卡牌，你从牌堆或者弃牌堆中获得一张伤害类卡牌。
  - 引用：实现 2 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/lvbu-shen-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-lvbu-shen.ts`×2、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 神愤（lvbu_shen_shenfen）

- 神吕布（lvbu_shen） · `lvbu_shen_shenfen`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以移去6个“暴怒”标记，对所有其他角色各造成1点伤害，然后这些角色依次弃置装备区里的所有牌并依次弃置四张手牌，若如此做，你翻面。
  - 引用：实现 1 处（`src/engine/game-actions/lvbu-shen-skills.ts`×1）；AI 8 处（`src/engine/local-ai-play.ts`×6、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-lvbu-shen.ts`×4、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [神吕布技能介绍与玩法（站点：三国杀移动版官网）](https://www.sanguosha.cn/index.php/hero-detail-144.html)
- [2] [神之怒火——神吕布核心团攻略（站点：三国杀官方社区）](https://club.sanguosha.com/young/thread-1446029-1-1.html)

### 狂暴

- 游戏开始获得 2 个暴怒标记；造成或受到 1 点伤害后再获得 1 个。暴怒是无前、神愤的资源，可适当卖血和打伤害攒标记；但本身是摸牌白，血线不能压得太低。（来源：[1]）

### 无谋

- 普通锦囊只能当普通杀使用或打出，此杀指定目标数等同于转化前锦囊的目标；南蛮、万箭、顺拆等多目标锦囊转杀可多目标输出，关键单目标锦囊不要硬转。（来源：[1]）

### 无前

- 移去 2 个暴怒标记，令一名角色防具失效并获得无双，直至下次使用伤害牌未造成伤害；打防具核心前先开无前，再出杀；杀次数 +X（X 为当前被无前的角色数）。（来源：[1]）
- 无前弃两枚标记获得无双并无视防具，除击杀或必要压血外不常用；单点开荒时优先留给高防核心，不要为普通目标浪费标记。（来源：[2]）

### 神愤

- 攒够 6 个暴怒标记再开；全场残血、敌方手牌装备被拆空时收益最大，出牌阶段对所有其他角色各造成 1 点伤害，然后依次弃光装备区牌并弃四张手牌，最后翻面。（来源：[1]）

### 神愤代价取舍

- 神愤会波及队友装备与手牌，己方抱团残血时慎开；翻面是硬代价，开完后要等翻回再滚雪球；标记不足时优先把标记留给无前单点压血，不要硬攒神愤。（来源：[1]）

### 其他要点

- 结束阶段若手牌中没有伤害类卡牌，可从牌堆或弃牌堆获得一张伤害牌，回合外注意保留至少一张伤害牌衔接下回合。（来源：[1]）
- 暴怒标记相当于一点血，前期标记珍贵；早期可用掉体力换取锦囊使用，标记充足或不追求大招时再扔标记。（来源：[2]）

### 神愤是主要爆发点

- 等全场防御牌不多、AOE 能累计更多标记时再打出；打击全场造成的伤害可继续获得标记，翻面翻回后可再次放大招滚雪球。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（神吕布）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 狂暴**（神吕布）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **机制 · 无谋**（神吕布）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 无谋**（神吕布）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 无前**（神吕布）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **时机 · 神愤**（神吕布）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 神愤**（神吕布）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 神愤**（神吕布）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **代价 · 神愤**（神吕布）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lvbu_shen
```
