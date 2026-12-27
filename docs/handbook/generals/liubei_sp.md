---
schema: 3
id: liubei_sp
name: SP刘备
status: auto-draft
sourceHash: 55f21e974d676508276281228f98c4d7939393edd5a68271131f2a4ec733c077
---

# SP刘备（liubei_sp）

## 形态详情

- 技能组：SP刘备（liubei_sp）
- 定位：直伤 / 决斗
- 合并形态数：1
- 审校优先级：9（变体（SP）；长文本技能：乘变）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`55f21e974d67`
- 同族其他技能组（技能组不同，不合并）：[刘备 / 界刘备（liubei）](../generals/liubei&liubei_jie.md)、[神刘备（liubei_shen）](../generals/liubei_shen.md)、[闪刘备（liubei_shan）](../generals/liubei_shan.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP刘备（liubei_sp） | 4 / male / shu | `brawl` | 直伤 / 决斗 | 乘变 | auto-draft |

### SP刘备（liubei_sp）

- 定位：直伤 / 决斗
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：SP（基武将：刘备（liubei））
- 技能：乘变（`liubei_sp_chengbian`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/liubei_sp.json`。

## 技能组与差异

### 乘变（liubei_sp_chengbian）

- SP刘备（liubei_sp） · `liubei_sp_chengbian`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段和结束阶段，你可以摸一张牌并与一名角色延时拼点，然后视为对其使用一张【决斗】。此【决斗】结算过程中，双方各限X次（X为各自手牌数的一半，向下取整）可以将一张手牌当【杀】打出。结算后公开结果，拼点赢的角色将手牌摸至体力上限。你的拼点牌点数+X（X为当前游戏轮数且至多为4）。
  - 引用：实现 10 处（`src/engine/game-actions/liubei-sp-skills.ts`×6、`src/engine/game-actions/liubei-sp-trigger.ts`×2、`src/engine/activation-preselect.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-liubei-sp.ts`×2、`checks/engine/_checks-spec-optional-22.ts`×2、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [SP刘备乘变规则解析：延时拼点与决斗（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E5%88%98%E5%A4%87)

### 乘变在准备阶段和结束阶段各可发动

- 摸一张牌并与一名角色延时拼点，然后视为对其使用一张【决斗】；决斗结算中双方各限 X 次（X 为各自手牌数的一半，向下取整）把手牌当杀打出。（来源：[1]）

### 其他要点

- 选目标优先找手牌少、杀存量少的敌人；拼点牌点数+当前游戏轮数（至多4），轮次越往后拼点优势越大，残局更敢主动拼点。（来源：[1]）
- 结算后公开拼点结果，赢的角色把手牌摸至体力上限；赢了自己则补满后留防御，赢了敌人则其补牌，发动前先算清自己还剩多少防御牌。（来源：[1]）

### 转化优先级

- 决斗需要打出杀时，先用手里用不出去的小点牌/废牌当杀；桃、无懈、装备等关键牌保留，不要为响应决斗把手牌打空。（来源：[1]）

### 手牌数决定能当杀打出的次数

- 手牌少时优先把关键杀留给决斗响应，手牌多时再用废牌凑次数；结束阶段发动若自己血线低，先留牌再拼点。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP刘备）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 乘变**（SP刘备）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 乘变**（SP刘备）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 乘变**（SP刘备）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liubei_sp
```
