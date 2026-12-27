---
schema: 3
id: lidian
name: 李典 / 界李典
status: auto-draft
sourceHash: 5f8f2c3b606f6a48b5cabbbdd306df47e4a1b468ab608bdc1ea16009498b3899
---

# 李典 / 界李典（lidian）

## 形态详情

- 技能组：李典（lidian）、界李典（lidian_jie）
- 定位：牌差 / 多摸牌
- 合并形态数：2
- 审校优先级：7（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`5f8f2c3b606f`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 李典（lidian） | 3 / male / wei | `balance`、`balance_ext` | 牌差 / 多摸牌 | 恂恂、忘隙 | auto-draft |
| 界李典（lidian_jie） | 3 / male / wei | `brawl` | 牌差 / 多摸牌 | 恂恂、忘隙 | auto-draft |

### 李典（lidian）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / wei
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：恂恂（`lidian_xunxun`）、忘隙（`lidian_wangxi`）

### 界李典（lidian_jie）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：界（基武将：李典（lidian））
- 技能：恂恂（`lidian_xunxun`）、忘隙（`lidian_jie_wangxi`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/lidian.json`。

## 技能组与差异

### 恂恂（lidian_xunxun）

- 李典（lidian）、界李典（lidian_jie） · `lidian_xunxun`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段开始时，你可以观看牌堆顶四张牌，将其中两张以任意顺序置于牌堆顶，其余置于牌堆底。
  - 引用：实现 5 处（`src/engine/turn-phase-flow.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-lidian.ts`×4、`checks/engine/_checks-spec-optional-38.ts`×2）；登记：否
- 文本一致性：一致

### 忘隙（lidian_wangxi）

- 界李典（lidian_jie） · `lidian_jie_wangxi`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你对其他角色造成1点伤害后，或受到其他角色造成的1点伤害后，你可以摸两张牌，然后交给其一张牌。
  - 引用：实现 10 处（`src/engine/game-actions/lidian-skills.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/respond-skill-activate.ts`×2 等 4 个文件）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 12 处（`checks/engine/_checks-lidian.ts`×8、`checks/engine/_skill-confirm-policy.ts`×2、`checks/engine/_variant-text-data.ts`×2）；登记：否
- 李典（lidian） · `lidian_wangxi`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你对其他角色造成1点伤害后，或受到其他角色造成的1点伤害后，你可以与其各摸一张牌。
  - 引用：实现 4 处（`src/engine/game-actions/lidian-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-skill-activate.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-lidian.ts`×3、`checks/engine/_skill-confirm-policy.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [标选排位李典攻略：恂恂与忘隙（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?goto=findpost&mod=redirect&pid=8758269&ptid=422022)
- [2] [界限突破武将李典攻略文（站点：三国杀OL官网）](https://www.sanguosha.com/news/20161101_9534_4718)

### 恂恂

- 摸牌阶段开始时看牌堆顶四张，选两张置顶、其余置底；四选二提高手牌质量，优先挑当前局面最需要的伤害牌、防御牌与桃酒，剩下的牌压底控堆。（来源：[1]）
- 恂恂不能改判判定牌，主要用于摸牌质量与控底；无关键判定要改时，按自己手牌缺口选牌，不必强行给队友留顶牌。（来源：[1]）
- 恂恂类似观星但更稳定，无法控制他人判定与手牌，附带控牌堆底功能；选置顶的两张时兼顾本轮爆发与下一轮续牌。（来源：[2]）

### 忘隙按形态区分

- 标李典造成或受到1点伤害后，与对方各摸一张；界李典造成或受到1点伤害后自己摸两张，再交给对方一张，牌差流向自己、给牌主动权在界李典。（来源：[1]）

### 忘隙给牌目标

- 优局求稳可以不刷敌人、不给对面牌；劣局求拼再放开刷牌；交给队友优先补防御牌，交给敌人只给用不出去的废牌。（来源：[1]）

### 局势判断

- 优局甚至可以忘掉忘隙不触发，避免给对面补牌；均势开AOE时再靠忘隙补足手牌消耗。（来源：[1]）

### 忘隙可攻可防

- 人多局刷出诸葛连弩配合AOE时爆发致命；防御端则在对敌方补牌影响不大时为自己刷防御牌，与队友配合拉动牌差。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（李典、界李典）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 恂恂**（李典、界李典）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **复用 · 恂恂**（李典）：与 界李典 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 忘隙**（李典、界李典）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **复用 · 恂恂**（界李典）：与 李典 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lidian
```
