---
schema: 3
id: diaochan_sp
name: SP貂蝉
status: auto-draft
sourceHash: 3db7eaa9d9b2fc20d2e84bf612553b85cdf0841847ae80950af389d638f5824e
---

# SP貂蝉（diaochan_sp）

## 形态详情

- 技能组：SP貂蝉（diaochan_sp）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：7（变体（SP））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：10 条操作逻辑
- 本文件源哈希：`3db7eaa9d9b2`
- 同族其他技能组（技能组不同，不合并）：[貂蝉 / 界貂蝉（diaochan）](../generals/diaochan&diaochan_jie.md)、[神貂蝉（diaochan_shen）](../generals/diaochan_shen.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP貂蝉（diaochan_sp） | 3 / female / qun | `brawl` | 辅助 / 特殊辅助 | 秘会、死志 | auto-draft |

### SP貂蝉（diaochan_sp）

- 定位：辅助 / 特殊辅助
- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：SP（基武将：貂蝉（diaochan））
- 技能：秘会（`diaochan_sp_mihui`）、死志（`diaochan_sp_sizhi`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/diaochan_sp.json`。

## 技能组与差异

### 秘会（diaochan_sp_mihui）

- SP貂蝉（diaochan_sp） · `diaochan_sp_mihui`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每轮结束时，你可以选择一名男性角色，你先执行一个含三个你选择的阶段的额外回合，然后其执行一个含剩余三个阶段的额外回合。
  - 引用：实现 7 处（`src/engine/game-actions/jiaxu-sp-skills.ts`×7）；AI 3 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-10.ts`×3、`checks/engine/_checks-spec-optional-22.ts`×2）；登记：是
- 文本一致性：一致

### 死志（diaochan_sp_sizhi）

- SP貂蝉（diaochan_sp） · `diaochan_sp_sizhi`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段或当你受到伤害后，你可摸两张牌并拼点：除非赢的拼点牌为红色，否则须重复此流程；然后此回合结束阶段，你失去没赢次数点体力。
  - 引用：实现 7 处（`src/engine/game-actions/diaochan-sp-sizhi.ts`×3、`src/engine/game-actions/jiaxu-sp-skills.ts`×2、`src/engine/activation-preselect.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-skills-10.ts`×6、`checks/engine/_checks-core.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀：貂蝉（蚀心入魔·贪 受困仙子 貂蝉：秘会/死志 规则集描述与评析）（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E8%B2%82%E8%9D%89)
- [2] [受困仙子貂蝉 秘会/死志 制图卡（站点：微博）](https://m.weibo.cn/detail/5372823599842384)

### 定位

- 特殊辅助兼爆发型，核心循环是秘会——每轮结束时选择一名男性角色，你先执行一个含三个自选阶段的额外回合，然后其执行含剩余三个阶段的额外回合。（来源：[1]）

### 秘会选阶段

- 自己的额外回合优先保留摸牌阶段、出牌阶段、结束阶段；拆分给对方的剩余阶段可安排弃牌阶段，用来恶心敌人，也可灵活拆分配合队友补牌输出。（来源：[1]）

### 秘会选男性队友

- 额外回合用来补牌、输出；选男性敌人则拆分其阶段，削弱其行动节奏。（来源：[1]）

### 死志

- 准备阶段或受到伤害后，摸两张牌并与一名角色拼点：除非赢的拼点牌为红色，否则重复此流程；然后此回合结束阶段，你失去没赢次数点体力。（来源：[1]）

### 卖血安全线

- 拼点没赢就累计没赢次数，结束阶段扣等量体力；3体力脆皮，血量紧张时不要主动吃伤害触发死志。（来源：[1]）

### 手里留红色大点牌去拼点

- 拼赢且拼点牌为红色即可终止重复流程；手牌差时拼点容易连续没赢，崩盘掉血。（来源：[1]）

### 秘会

- 秘会的额外回合只要不安排结束阶段，就能免掉死志在结束阶段的扣血；规划阶段拆分时可利用这一点规避卖血反噬。（来源：[1]）
- 死志摸的两张牌优先留防御牌和拼点大点；武将整体偏脆，身份局先隐藏身份，再靠秘会突然发动突袭。（来源：[1]）

### 按仓库当前文本

- 秘会每轮结束时选择一名男性角色，你先执行含三个你选择的阶段的额外回合，再由其执行剩余三个阶段的额外回合；死志为准备阶段或受伤后摸两张牌拼点，未赢红牌则重复流程，结束阶段扣没赢次数点体力。（来源：[2]）

### 其他要点

- 额外回合拆阶段是本将的核心操作位，每轮发动前先想清楚三个阶段留给自己、哪三个阶段交给对方。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP貂蝉）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 秘会**（SP貂蝉）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 死志**（SP貂蝉）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **留牌 · 死志**（SP貂蝉）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=diaochan_sp
```
