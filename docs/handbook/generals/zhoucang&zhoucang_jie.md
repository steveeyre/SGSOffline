---
schema: 3
id: zhoucang
name: 周仓 / 界周仓
status: auto-draft
sourceHash: 5b548776fbd921f7fc743dba73c5fdd368e6db7a4cf9704ff03b76ef8fe17ee5
---

# 周仓 / 界周仓（zhoucang）

## 形态详情

- 技能组：周仓（zhoucang）、界周仓（zhoucang_jie）
- 定位：菜刀 / 多刀；菜刀 / 强中
- 合并形态数：2
- 审校优先级：5（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`5b548776fbd9`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 周仓（zhoucang） | 4 / male / shu | `balance`、`balance_ext` | 菜刀 / 多刀 | 忠勇 | auto-draft |
| 界周仓（zhoucang_jie） | 4 / male / shu | `brawl` | 菜刀 / 强中 | 忠勇 | auto-draft |

### 周仓（zhoucang）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：忠勇（`zhoucang_zhongyong`）

### 界周仓（zhoucang_jie）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：界（基武将：周仓（zhoucang））
- 技能：忠勇（`zhoucang_jie_zhongyong`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhoucang.json`。

## 技能组与差异

### 忠勇（zhoucang_zhongyong）

- 界周仓（zhoucang_jie） · `zhoucang_jie_zhongyong`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】后，你可以将此【杀】以及目标角色使用的【闪】交给一名其他角色，若其获得的牌中有红色，则其可以对你攻击范围内的角色使用一张【杀】。若其获得的牌中有黑色，其摸一张牌。
  - 引用：实现 6 处（`src/engine/game-actions/card-play-tail.ts`×4、`src/engine/hand-tendency.ts`×2）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 5 处（`checks/engine/_checks-skills-2.ts`×3、`checks/engine/_variant-text-data.ts`×2）；登记：否
- 周仓（zhoucang） · `zhoucang_zhongyong`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你对其他角色使用【杀】结算结束后，你可以将此【杀】或目标角色使用的【闪】交给另一名其他角色，然后若你交给其的牌为红色，其可以对你攻击范围内的一名角色使用一张【杀】。
  - 引用：实现 3 处（`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-2.ts`×2、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [周仓忠勇自编FAQ（站点：三国杀十周年）](https://sanguosha.game.360.cn/211282862/211290418/211373969.html?channel=617280003&from=473900010317&placeid=172803)
- [2] [周仓忠勇收益分类解析（站点：抖音百科）](https://m.baike.com/wiki/%E5%91%A8%E4%BB%93/19402610)
- [3] [周仓各版本忠勇描述（站点：三国杀 Wiki）](https://sanguosha.fandom.com/zh/wiki/%E5%91%A8%E4%BB%93)

### 界周仓忠勇

- 当你使用【杀】后，你可以将此【杀】以及目标角色使用的【闪】交给一名其他角色；若其获得的牌中有红色，其可以对你攻击范围内的角色使用一张【杀】；若其获得的牌中有黑色，其摸一张牌。（来源：[1]）

### 形态差异

- 标周仓只能交杀或闪之一，红色才触发队友追杀；界周仓可把杀+闪一起交出，有红追杀、有黑摸一张；两种形态都不能把牌交给自己，队友追杀也不能以周仓为目标。（来源：[1]）

### 忠勇

- **给牌目标**：牌交给攻击范围内能出杀的队友，优先把红杀/红闪转给有杀的队友配合追刀；自己至少留防御牌，不要把杀闪全交光。（来源：[1]）
- 忠勇在杀与濒死求桃、刚烈、雷击等全部结算完后才发动；攻击范围内已无角色时，系统仍会询问队友是否出杀，但无合法目标。（来源：[1]）

### 忠勇收益分两部分

- 交杀或闪给一名角色恒为+1牌差；交红色牌才触发队友追一张杀。黑杀配敌方不出闪时只能交黑杀，不触发追杀；红杀或敌方出闪时把闪/红杀转给队友收益最高。（来源：[2]）

### 其他要点

- 界周仓版本可把当作杀使用的两张手牌或对方闪交给一名目标以外角色；按当前形态文本执行交牌数量与红黑分支，不要混用标周仓与界周仓的结算。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（周仓、界周仓）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 忠勇**（周仓、界周仓）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **目标 · 忠勇**（周仓、界周仓）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 忠勇**（周仓、界周仓）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhoucang
```
