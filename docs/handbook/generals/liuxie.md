---
schema: 3
id: liuxie
name: 刘协
status: auto-draft
sourceHash: 835f150d816160d619f5385014f33ec7f431f62a0af63f069ba34cc1e553fd3c
---

# 刘协（liuxie）

## 形态详情

- 技能组：刘协（liuxie）
- 定位：辅助 / 主动补牌
- 合并形态数：1
- 审校优先级：12（主公技模式差异）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：10 条操作逻辑
- 本文件源哈希：`835f150d8161`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 刘协（liuxie） | 3 / male / qun | `brawl` | 辅助 / 主动补牌 | 天命、密诏、坠庭 | auto-draft |

### 刘协（liuxie）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 副标签：额外摸牌
- 技能：天命（`liuxie_tianming`）、密诏（`liuxie_mizhao`）、坠庭（`liuxie_zhuiting`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/liuxie.json`。

## 技能组与差异

### 天命（liuxie_tianming）

- 刘协（liuxie） · `liuxie_tianming`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为【杀】的目标后，你可以弃置两张牌（不足则全弃）并摸两张牌。然后全场体力值唯一最多的其他角色也可以如此做。
  - 引用：实现 10 处（`src/engine/game-actions/card-play.ts`×4、`src/engine/game-actions/responses/support.ts`×4、`src/engine/activation-preselect.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_checks-spec-optional-29.ts`×2、`checks/engine/_checks-skills-2.ts`×1）；登记：否
- 文本一致性：一致

### 密诏（liuxie_mizhao）

- 刘协（liuxie） · `liuxie_mizhao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以将所有手牌（至少一张）交给一名其他角色，令其与你选择的另一名其他角色拼点。赢的角色视为对没赢的角色使用一张普通【杀】。
  - 引用：实现 7 处（`src/engine/game-actions/skill-resolve.ts`×5、`src/engine/game-actions/pindian.ts`×1、`src/engine/general-meta.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai.ts`×1、`checks/engine/_checks-skills-2.ts`×1 等 5 个文件）；登记：是
- 文本一致性：一致

### 坠庭（liuxie_zhuiting）

- 刘协（liuxie） · `liuxie_zhuiting`（被动技（passive）；on_used_as_target；主公技）
  - 权威描述：主公技，在一张锦囊牌对你生效前，其他群势力角色可将一张与之颜色相同的手牌当【无懈可击】使用。
  - 引用：实现 2 处（`src/engine/card-utils.ts`×1、`src/engine/game-actions/lord-more-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-shixie.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [咸话心得：刘协 天命/密诏 玩法分析（站点：三国杀官方社区·咸话）](https://xhgame.sanguosha.cn/detail.html?id=12871693)
- [2] [三国杀刘协 技能介绍与玩法（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/hero-detail-61.html)
- [3] [三国杀刘协 武将技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/73)

### 天命

- 成为【杀】的目标后，弃置两张牌（不足则全弃）并摸两张牌；然后全场体力值唯一最多的其他角色也可以如此做。（来源：[1]）
- **代价取舍**：带优质防具（八卦阵、仁王盾等）且手牌不多时，发动会被迫弃装备，得不偿失，不是每次被杀都要开；弃牌先弃废牌，防具与关键闪、桃不动。（来源：[1]）
- **补牌分配**：天命摸的牌先留足回合外防御；若体力唯一最高的角色是敌方，发动等于帮其制衡牌，这种局面慎开。（来源：[1]）
- 天命的手牌调整可以通过密诏空城后被动触发（无牌直接摸两张）；但体力最高的角色也能享受调整，先确认其是否为己方。（来源：[2]）
- 天命弃牌不足则全弃、无牌则不弃；手牌只剩关键防御牌时，被指定为杀目标后可考虑不发动。（来源：[3]）

### 密诏

- 出牌阶段限一次，将所有手牌（至少一张）交给一名其他角色，令其与你选择的另一名其他角色拼点；赢的角色视为对没赢的角色使用一张普通【杀】。（来源：[1]）
- **给牌目标**：交牌对象选手牌点数较大、能拼赢的队友；拼点对象选敌方残血核心；交牌后自己空城，注意回合外防御。（来源：[1]）
- **转化优先级**：交出去的是全部手牌，无法挑选；手里留Q、K、A点大牌再发动，点数小容易拼输资敌；无大牌时不轻易开。（来源：[1]）
- 密诏通过把手牌交给队友来攻击敌人，队友接牌拼点获胜后可无视距离出杀；队友手牌少、点数弱时不要硬交。（来源：[2]）
- 密诏是强力主技能，手牌较多时是补牌技；点数大的牌留给拼点，不要在回合内先用掉。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（刘协）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 天命**（刘协）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 天命**（刘协）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 密诏**（刘协）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 密诏**（刘协）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 密诏**（刘协）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 坠庭**（刘协）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **模式 · 坠庭**（刘协）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liuxie
```
