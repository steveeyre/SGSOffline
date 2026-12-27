---
schema: 3
id: chendeng_sp
name: SP陈登
status: auto-draft
sourceHash: 47feca5edbbbd386e5ef1111a23b650771dea2a78dfcdc6fe5c8b9cc2635a550
---

# SP陈登（chendeng_sp）

## 形态详情

- 技能组：SP陈登（chendeng_sp）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：13（变体（SP））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：10 条操作逻辑
- 本文件源哈希：`47feca5edbbb`
- 同族其他技能组（技能组不同，不合并）：[陈登（chendeng）](../generals/chendeng.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP陈登（chendeng_sp） | 4 / male / qun | `brawl` | 辅助 / 条件补牌 | 望族、营说、扶援 | auto-draft |

### SP陈登（chendeng_sp）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：SP（基武将：陈登（chendeng））
- 技能：望族（`chendeng_sp_wangzu`）、营说（`chendeng_sp_yingshuo`）、扶援（`chendeng_sp_fuyuan`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/chendeng_sp.json`。

## 技能组与差异

### 望族（chendeng_sp_wangzu）

- SP陈登（chendeng_sp） · `chendeng_sp_wangzu`（被动技（passive）；on_hp_changed）
  - 权威描述：每回合限一次，当你受到其他角色造成的伤害时，你可以弃置一张手牌，令此伤害-1。
  - 引用：实现 11 处（`src/engine/game-actions/brawl-damage-skills.ts`×3、`src/engine/game-actions/brawl-active-skills.ts`×2、`src/engine/game-actions/brawl-card-skills.ts`×2 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_rule-reconcile-check.ts`×5、`checks/engine/_checks-brawl-damage.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 营说（chendeng_sp_yingshuo）

- SP陈登（chendeng_sp） · `chendeng_sp_yingshuo`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以交给你攻击范围内的一名其他角色一张牌，令其选择一项：1.受到你对其造成的1点伤害；2.交给你至少两张牌。
  - 引用：实现 5 处（`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 5 个文件）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-active.ts`×1、`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_rule-reconcile-check.ts`×1）；登记：否
- 文本一致性：一致

### 扶援（chendeng_sp_fuyuan）

- SP陈登（chendeng_sp） · `chendeng_sp_fuyuan`（被动技（passive）；on_used_as_target）
  - 权威描述：当一名角色成为【杀】的目标后，若其本回合此前没有成为过红色牌的目标，你可以令其摸一张牌。
  - 引用：实现 10 处（`src/engine/game-actions/brawl-active-skills.ts`×2、`src/engine/game-actions/brawl-card-skills.ts`×2、`src/engine/game-actions/brawl-damage-skills.ts`×2 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-card.ts`×1、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [[新将陈登] 2.18-2.24 技能介绍：望族、营说、扶援（站点：三国杀十周年）](https://sanguosha.game.360.cn/211282862/211282802/211609723.html?channel=617960007&from=473900010330&placeid=179607/1000)
- [2] [三国杀:陈登 武将技能与FAQ（站点：萌娘百科）](https://mzh.moegirl.tw/%E4%B8%89%E5%9B%BD%E6%9D%80:%E9%99%88%E7%99%BB)

### 望族

- 每回合限一次，受到其他角色造成的伤害时，可弃置一张手牌令此伤害-1；关键集火、斩杀线伤害优先交牌格挡，小伤害或手牌紧张时可保留。（来源：[1]）
- 望族是受到其他角色伤害时的减伤响应，每回合只能发动一次；自己回合内已交过牌后，回合外再被打不再弃牌格挡。（来源：[2]）

### 望族弃牌代价

- 先弃用不上的废牌，闪、桃等防御牌不轻易交；本回合已发动过一次后不再交牌，避免误弃手牌。（来源：[1]）

### 营说

- 出牌阶段限一次，交给攻击范围内一名其他角色一张牌，令其选择受到你造成的1点伤害，或交给你至少两张牌；目标必须在攻击范围内，先确认距离与坐骑再选目标。（来源：[1]）
- 营说只能交给攻击范围内的角色，距离不足时先看坐骑/武器能否调整；交出一张牌后由对方选择受伤或反交两张，不要把关键防护牌当作交易素材。（来源：[2]）

### 营说目标优先级

- 手牌厚、装备多的敌方适合逼其交两张牌；残血敌方可走1点伤害压斩杀；给出的牌选低价值牌，别把关键装备、闪送人。（来源：[1]）

### 营说排序

- 先确认攻击范围内目标与手牌结构，再决定先营说还是先出杀；一张牌换两张牌或1点伤害，是回合内主要赚牌与压制手段。（来源：[1]）

### 扶援

- 一名角色成为【杀】目标后，若其本回合此前没成为过红色牌目标，可令其摸一张牌；优先给被首杀、尚未吃红色牌的队友补牌，已被红色牌指定过的目标不再触发。（来源：[1]）
- 扶援的触发前提是目标本回合没成为过红色牌的目标；队友先被红色锦囊/红杀指定过后，扶援不再生效，补牌时机尽量靠前。（来源：[2]）
- 扶援摸到的牌由队友自留防御；辅助位自己回合外也要留足闪，不要为给牌或逼牌把自己打空。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP陈登）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 望族**（SP陈登）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 望族**（SP陈登）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 望族**（SP陈登）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 营说**（SP陈登）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 营说**（SP陈登）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 营说**（SP陈登）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 扶援**（SP陈登）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 扶援**（SP陈登）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chendeng_sp
```
