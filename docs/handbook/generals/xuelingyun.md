---
schema: 3
id: xuelingyun
name: 薛灵芸
status: auto-draft
sourceHash: 31841cb89c2a1f296ac97468849528d44d59195bd69f28a96608b413db64fa84
---

# 薛灵芸（xuelingyun）

## 形态详情

- 技能组：薛灵芸（xuelingyun）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`31841cb89c2a`
- 同族其他技能组（技能组不同，不合并）：[SP薛灵芸（xuelingyun_sp）](../generals/xuelingyun_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 薛灵芸（xuelingyun） | 3 / female / wei | `brawl` | 牌差 / 多摸牌 | 霞泪、暗织 | auto-draft |

### 薛灵芸（xuelingyun）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：无
- 技能：霞泪（`xuelingyun_xialei`）、暗织（`xuelingyun_anzhi`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xuelingyun.json`。

## 技能组与差异

### 霞泪（xuelingyun_xialei）

- 薛灵芸（xuelingyun） · `xuelingyun_xialei`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当你的红色牌进入弃牌堆后，你可以观看牌堆顶的X张牌（X为3减此前本回合发动过此技能的次数），获得其中一张并可以将其余牌置于牌堆底。
  - 引用：实现 2 处（`src/engine/game-actions/brawl-passive-new-skills.ts`×2）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

### 暗织（xuelingyun_anzhi）

- 薛灵芸（xuelingyun） · `xuelingyun_anzhi`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：出牌阶段，或当你受到伤害后，你可以进行一次判定，若结果为：红色，你重置“霞泪”的发动次数；黑色，你可以令一名角色（当前回合角色除外）获得本回合进入弃牌堆的两张牌且本回合此技能失效。
  - 引用：实现 2 处（`src/engine/game-actions/brawl-active-new-skills.ts`×1、`src/engine/game-actions/brawl-passive-new-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [10.1241 霓裳缀红泪·薛灵芸（站点：哔哩哔哩专栏）](https://www.bilibili.com/read/cv22166851/)

### 霞泪

- 当你的红色牌进入弃牌堆后，观看牌堆顶X张牌（X为3减此前本回合发动过此技能的次数），获得其中一张并可以将其余牌置于牌堆底；控顶找关键牌的同时垫牌底。（来源：[1]）

### 暗织

- 出牌阶段，或当你受到伤害后，可以进行一次判定：红色重置“霞泪”的发动次数；黑色令一名角色（当前回合角色除外）获得本回合进入弃牌堆的两张牌，本回合此技能失效。（来源：[1]）

### 补牌分配

- 霞泪观到的牌优先留防御牌（闪、桃、装备），过牌锦囊可留给下回合配合；暗织判黑发给队友的牌质量取决于霞泪垫过的弃牌堆，先控底再发。（来源：[1]）

### 卖血安全线

- 判红重置霞泪次数是血赚；判黑要交出本回合弃牌堆两张牌且暗织本回合失效。残血被打时先看弃牌堆有没有给队友的好牌，没有好牌时暗织发牌等于白送。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（薛灵芸）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 霞泪**（薛灵芸）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 霞泪**（薛灵芸）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 暗织**（薛灵芸）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **结算 · 暗织**（薛灵芸）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 暗织**（薛灵芸）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuelingyun
```
