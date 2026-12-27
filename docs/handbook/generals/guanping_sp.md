---
schema: 3
id: guanping_sp
name: SP关平
status: auto-draft
sourceHash: 4ab7e7e758f9bd1ca5f58714ccefdabb51b46c800ac9c4a3002f798c95ce9d08
---

# SP关平（guanping_sp）

## 形态详情

- 技能组：SP关平（guanping_sp）
- 定位：菜刀 / 连杀
- 合并形态数：1
- 审校优先级：10（变体（SP）；无检查引用：义继）
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`4ab7e7e758f9`
- 同族其他技能组（技能组不同，不合并）：[界关平（guanping_jie）](../generals/guanping_jie.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP关平（guanping_sp） | 4 / male / shu | `brawl` | 菜刀 / 连杀 | 义继、龙吟 | auto-draft |

### SP关平（guanping_sp）

- 定位：菜刀 / 连杀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：义继（`guanping_sp_yiji`）、龙吟（`guanping_sp_longyin`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 义继**：「义继」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 义继（guanping_sp_yiji）

- SP关平（guanping_sp） · `guanping_sp_yiji`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以将一张红色牌当【杀】使用或打出。
  - 引用：实现 3 处（`src/engine/game-actions/card-play.ts`×1、`src/engine/game-actions/card-use.ts`×1、`src/engine/game-actions/guanping-sp-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×3、`src/engine/ai-respond-helpers.ts`×1、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 龙吟（guanping_sp_longyin）

- SP关平（guanping_sp） · `guanping_sp_longyin`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当一名角色使用或打出【杀】时，你可以弃置一张牌令此【杀】不计入次数限制。若此【杀】为红色，你于回合结束时摸一张牌；若你弃置的牌与此【杀】颜色相同，其于回合结束时摸一张牌。
  - 引用：实现 2 处（`src/engine/game-actions/card-play.ts`×1、`src/engine/game-actions/guanping-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-b22.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [关平武将技能解析（龙吟助爆与弃牌取舍）（站点：三国杀一将成名十周年）](https://sanguosha.game.360.cn/211282862/211290418/211372801.html)
- [2] [为什么环境越阴间关平越强（站点：网易订阅）](https://www.163.com/dy/article/KQQEH6P30546I6UX.html)

### 龙吟

- 当一名角色使用或打出【杀】时，你可以弃置一张牌令此杀不计入次数限制；菜刀队友多刀爆发时优先发动，帮其补出额外一刀。（来源：[1]）
- 龙吟靠弃自己一牌换队友一次出杀次数，红杀时自己摸牌制衡；组阵时配合能稳定出红杀的菜刀武将，弃牌代价最低、收益最稳。（来源：[2]）

### 代价取舍

- 弃牌优先弃冗余小牌、冗余装备，别弃本回合还要用的红牌或关键防御牌；红杀触发后你于回合结束摸一张牌，相当于制衡一牌。（来源：[1]）

### 其他要点

- 若你弃置的牌与此杀颜色相同，出杀者回合结束时再摸一张牌，尽量凑同色弃牌放大团队收益。（来源：[1]）

### 补牌分配

- 龙吟摸回的牌优先留【闪】保自己血线；定位是辅助助爆，不要把队友的爆发牌都消耗在自己身上。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP关平）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 义继**（SP关平）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **留牌 · 义继**（SP关平）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 龙吟**（SP关平）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 龙吟**（SP关平）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 龙吟**（SP关平）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guanping_sp
```
