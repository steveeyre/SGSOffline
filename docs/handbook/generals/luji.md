---
schema: 3
id: luji
name: 陆绩
status: auto-draft
sourceHash: a157a089d272d3b4ab6d84c0e577879a15a37672bfff7a936145d5ba4540304f
---

# 陆绩（luji）

## 形态详情

- 技能组：陆绩（luji）
- 定位：防御 / 团队防御
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：11 条操作逻辑
- 本文件源哈希：`a157a089d272`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 陆绩（luji） | 3 / male / wu | `brawl` | 防御 / 团队防御 | 怀橘、遗礼、整论 | auto-draft |

### 陆绩（luji）

- 定位：防御 / 团队防御
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：怀橘（`luji_huaiyu`）、遗礼（`luji_yili`）、整论（`luji_zhenglun`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/luji.json`。

## 技能组与差异

### 怀橘（luji_huaiyu）

- 陆绩（luji） · `luji_huaiyu`（被动技（passive）；on_game_start）
  - 权威描述：游戏开始时，你获得3个“橘”标记。（有“橘”的角色受到伤害时，其可以防止此伤害，然后移去一个“橘”；有“橘”的角色摸牌阶段额外摸一张牌）。
  - 引用：实现 3 处（`src/engine/game-actions/game-start.ts`×1、`src/engine/game-actions/luji-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/modes/_checks-oddity.ts`×3）；登记：否
- 文本一致性：一致

### 遗礼（luji_yili）

- 陆绩（luji） · `luji_yili`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以失去1点体力或移去1个“橘”，令一名其他角色获得“橘”。
  - 引用：实现 8 处（`src/engine/game-actions/options.ts`×2、`src/engine/turn-action-phase.ts`×2、`src/engine/activation-preselect.ts`×1 等 6 个文件）；AI 3 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-spec-optional-2.ts`×1）；登记：否
- 文本一致性：一致

### 整论（luji_zhenglun）

- 陆绩（luji） · `luji_zhenglun`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段开始时，若你的“橘”数量小于你的体力上限，你可以跳过此阶段并获得一个“橘”，然后将手牌摸至X（X为“橘”的数量）。
  - 引用：实现 7 处（`src/engine/turn-phase-flow.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/luji-skills.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-spec-optional-48.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [武将介绍——陆绩（站点：三国杀移动版官网）](https://www.sanguosha.cn/index.php/guide-info-30.html)
- [2] [三国杀：橘里橘气！陆绩解析（站点：搜狐）](https://www.sohu.com/a/397609862_120676382)
- [3] [【彗星】攻略 瑚琏之器——陆绩（站点：4399游戏吧）](https://my.4399.com/yxsgs/gonglue/26419)
- [4] [三国杀（新区）武将陆绩攻略（站点：7k7k）](http://web.7k7k.com/games/sgsxq/gonglue/99621.html)

### 怀橘

- 游戏开始获得3个“橘”标记；有“橘”的角色受到伤害时可以防止此伤害，然后移去一个“橘”；有“橘”的角色摸牌阶段额外摸一张牌。（来源：[1]）
- **卖血安全线**：一个橘只挡一次伤害，无关伤害值，酒杀也只耗一个橘；橘不可选择发动，注意保护橘数量；被多刀连续集火时橘消耗很快，不能当成全免防御。（来源：[1]）
- **补牌分配**：有橘自带英姿过牌；橘是团队共享防御，留橘给自己保命优先，再考虑给队友；陆绩死亡后场上所有“橘”标记失去。（来源：[1]）
- 怀橘防伤是锁定节奏，无法主动保留；橘被打掉后要靠整论或遗礼补回，别把剩余橘一次性交光。（来源：[3]）

### 遗礼

- 出牌阶段开始时，可以失去1点体力或移去1个“橘”，令一名其他角色获得“橘”。（来源：[1]）
- **卖血安全线**：给队友橘优先用失去体力的方式，保住自己的橘继续提供防伤与过牌；自己残血时才移橘；遗礼在出牌阶段开始时发动，先于出牌。（来源：[1]）
- 有橘角色摸牌阶段多摸一张，陆绩自带英姿；摸到的牌先留防御，再把多余资源通过遗礼分给队友。（来源：[4]）

### 橘的收益通常不低于桃

- 既防一次伤害又多摸一张牌；开局三橘让前期很难被速推。（来源：[2]）

### 其他要点

- 怕多刀集火（关平、关羽、群赵云等多刀组合）；单刀伤害有橘兜底，连续出杀时橘会被逐刀消耗。（来源：[2]）

### 遗礼把橘给队友

- 队友获得一次防伤并多摸一张牌；自己有桃时可以崩血送橘，保自己的橘换更多过牌。（来源：[3]）

### 遗礼是团队辅助核心

- 给队友橘等于多一张保命底牌加一张过牌；选择崩血还是移橘，按自己血量与橘存量权衡。（来源：[4]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（陆绩）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 怀橘**（陆绩）：触发时机 on_game_start：确认触发条件与是否值得发动，别错过响应窗口。
- **边界 · 怀橘**（陆绩）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 遗礼**（陆绩）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 遗礼**（陆绩）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **时机 · 整论**（陆绩）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luji
```
