---
schema: 3
id: sunshangxiang_xing
name: 星孙尚香
status: auto-draft
sourceHash: 8930affdceb644c4baf84a6bc70f2b6450ee4274f22fbde9fae3c3d7cc892197
---

# 星孙尚香（sunshangxiang_xing）

## 形态详情

- 技能组：星孙尚香（sunshangxiang_xing）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：8
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`8930affdceb6`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 星孙尚香（sunshangxiang_xing） | 3 / female / wu | `brawl` | 控制 / 影响手牌 | 闺忌、骄豪 | auto-draft |

### 星孙尚香（sunshangxiang_xing）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：无
- 技能：闺忌（`sunshangxiang_xing_guiji`）、骄豪（`sunshangxiang_xing_jiaohao`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 闺忌**：「闺忌」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **发动时机 · 闺忌**：「闺忌」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **发动时机 · 骄豪**：「骄豪」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 闺忌（sunshangxiang_xing_guiji）

- 星孙尚香（sunshangxiang_xing） · `sunshangxiang_xing_guiji`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每回合限一次，出牌阶段，你可以与一名手牌数小于你的男性角色交换手牌，然后其下个出牌阶段结束时，你可以与其交换手牌。
  - 引用：实现 1 处（`src/engine/game-actions/zhangfei-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-zhangfei-sp.ts`×2、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 骄豪（sunshangxiang_xing_jiaohao）

- 星孙尚香（sunshangxiang_xing） · `sunshangxiang_xing_jiaohao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：其他角色出牌阶段限一次，其可以将手牌中的一张装备牌置于你的装备区中；准备阶段，你获得X张【影】（X为你空置的装备栏数的一半且向上取整）。
  - 引用：实现 1 处（`src/engine/game-actions/zhangfei-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-zhangfei-sp.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（星孙尚香）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 闺忌**（星孙尚香）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 闺忌**（星孙尚香）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 骄豪**（星孙尚香）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 骄豪**（星孙尚香）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunshangxiang_xing
```
