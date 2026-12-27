---
schema: 3
id: chengpu
name: 程普 / 界程普
status: auto-draft
sourceHash: 30c56538214a1c658f9b87284f044aa0d0ba10ef1a81cefb97d7e94c1bed93fa
---

# 程普 / 界程普（chengpu）

## 形态详情

- 技能组：程普（chengpu）、界程普（chengpu_jie）
- 定位：回复
- 合并形态数：2
- 审校优先级：11（无检查引用：疠火；变体（界）；长文本技能：醇醪）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：11 条操作逻辑
- 本文件源哈希：`30c56538214a`
- 同族其他技能组（技能组不同，不合并）：[势程普（chengpu_shi）](../generals/chengpu_shi.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 程普（chengpu） | 4 / male / wu | `balance`、`balance_ext` | 回复 | 疠火、醇醪 | auto-draft |
| 界程普（chengpu_jie） | 4 / male / wu | `brawl` | 回复 | 醇醪、殷鉴 | auto-draft |

### 程普（chengpu）

- 定位：回复
- 体力/性别/势力：4 / male / wu
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：疠火（`chengpu_lihuo`）、醇醪（`chengpu_chunlao`）

### 界程普（chengpu_jie）

- 定位：回复
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：界（基武将：程普（chengpu））
- 技能：醇醪（`chengpu_jie_chunlao`）、殷鉴（`chengpu_jie_yinjian`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/chengpu.json`。

## 技能组与差异

### 疠火（chengpu_lihuo）

- 程普（chengpu） · `chengpu_lihuo`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：①当你使用火【杀】时，你可以多选择一个目标；②当你使用普通【杀】时，你可以将此【杀】改为火【杀】，然后此【杀】结算结束后，若此【杀】造成过伤害，你失去1点体力。
  - 引用：实现 3 处（`src/engine/game-actions/card-play.ts`×1、`src/engine/game-actions/card-use.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai-play-candidates.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 醇醪（chengpu_chunlao）

- 程普（chengpu） · `chengpu_chunlao`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，若你的武将牌上没有“醇”，你可以将若干张【杀】置于你的武将牌上，称为“醇”（当一名角色处于濒死状态时，你可以移去一张“醇”，令该角色视为使用一张【酒】）。
  - 引用：实现 5 处（`src/engine/turn-end-phase.ts`×2、`src/engine/game-actions/respond-confirm.ts`×1、`src/engine/game-state.ts`×1 等 4 个文件）；AI 3 处（`src/engine/ai-respond-helpers.ts`×1、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-3b.ts`×3、`checks/engine/_pending-coverage-check.ts`×1、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界程普（chengpu_jie） · `chengpu_jie_chunlao`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当你或与你相邻的角色的【杀】因弃置而置入弃牌堆后，你将此【杀】置于你的武将牌上，称为“醇”（你至多拥有九张“醇”；当一名角色处于濒死状态时，你可以移去X张“醇”，令该角色视为使用一张【酒】，X为你本轮以此法使用【酒】的次数）。
  - 引用：实现 8 处（`src/engine/turn-end-phase.ts`×3、`src/engine/game-actions/respond-confirm.ts`×2、`src/engine/game-state.ts`×2 等 4 个文件）；AI 4 处（`src/engine/ai-respond-helpers.ts`×2、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-3b.ts`×3、`checks/engine/_variant-text-data.ts`×2、`checks/engine/_pending-coverage-check.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

### 殷鉴（chengpu_yinjian）

- 界程普（chengpu_jie） · `chengpu_jie_yinjian`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当有至少两张牌不因使用或打出一次性进入弃牌堆时，你可以摸一张牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/chengpu-jie-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-3b.ts`×2、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界程普：突破在何处，强度又如何（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&ordertype=1&tid=1319091)
- [2] [程普武将资料与玩法（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-info.html?id=118)

### 醇醪

- 标程普醇醪只能在结束阶段、武将牌上没有醇时手动把手里的杀存成醇；界程普改为自己或相邻角色弃置的杀自动进醇，存醇方式两形态不能混用。（来源：[1]）
- 醇醪只收【杀】；标程普结束阶段酿酒会减少回合外手牌，首轮身份未明时可先存一批醇降低被集火概率。（来源：[1]）
- 尽早发动醇醪存好杀，之后才能在濒死时当酒救队友或自己；手里留够防御牌，别为存醇把手牌掏空。（来源：[2]）

### 其他要点

- 标程普每次救濒死消耗1张醇；界程普本轮每用一次酒，下次救人要多消耗1张醇（X递增），存醇至多9张，规划救人节奏时按形态区分。（来源：[1]）
- 存醇的素材优先用多余的杀，手里的防具、防御牌不要当醇存；醇留着救濒死队友或自己，不要提前消耗。（来源：[1]）
- 界程普相邻角色弃杀也能进醇，注意保护好相邻队友，同时留意醇的总数别超过9张。（来源：[1]）

### 普通杀改火杀后若造成过伤害要自失1点体力

- 只在需要补火焰伤害、连藤甲或配合连环传导时改火；敌人有闪、大概率打不中时不要白送体力。（来源：[1]）

### 疠火

- 火杀可多选一个目标，多目标时优先打相邻或连环敌人；残血时慎用疠火转化，避免自伤致死。（来源：[1]）
- 使用火杀可以额外指定目标，打击更多敌人；必要时发动疠火，以可能牺牲1点体力的代价换火焰伤害。（来源：[2]）

### 殷鉴

- 殷鉴在至少两张牌不因使用或打出一次性进入弃牌堆时触发摸1张；摸到的牌优先留防御，有多余的杀再补进攻。（来源：[1]）
- 殷鉴是被动补牌，不主动给队友分牌；醇救人时优先救濒死核心，其次自救。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（程普、界程普）：桃与回复优先保证自己/核心队友不进斩杀线，注意手牌上限与溢出。
- **时机 · 疠火**（程普）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 疠火**（程普）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **时机 · 醇醪**（程普）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **结算 · 醇醪**（程普、界程普）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 醇醪**（界程普）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 醇醪**（界程普）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 殷鉴**（界程普）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chengpu
```
