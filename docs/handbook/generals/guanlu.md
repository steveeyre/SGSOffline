---
schema: 3
id: guanlu
name: 管辂
status: auto-draft
sourceHash: 9149b846866e1dfd97c55170ddd6d0f46108cdfe58298a31b251791ed4c8718d
---

# 管辂（guanlu）

## 形态详情

- 技能组：管辂（guanlu）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：8（长文本技能：稽疑）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`9149b846866e`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 管辂（guanlu） | 3 / male / wei | `brawl` | 控制 / 减少手牌 | 稽疑、观象 | auto-draft |

### 管辂（guanlu）

- 定位：控制 / 减少手牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：稽疑（`guanlu_jiyi`）、观象（`guanlu_guanxiang`）

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 稽疑**：「稽疑」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **转化优先级 · 稽疑**：「稽疑」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 技能组与差异

### 稽疑（guanlu_jiyi）

- 管辂（guanlu） · `guanlu_jiyi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段或当你受到1点伤害后，你可以与一名其他角色拼点，重复直至你没赢，视为你使用一张目标和效果从所有拼点牌中组合的基本牌或普通锦囊牌。然后你判定【闪电】，结果由最后一轮拼点的赢家从所有拼点牌的花色和点数中组合。
  - 引用：实现 2 处（`src/engine/game-actions/guanlu-skills.ts`×1、`src/engine/game-actions/pindian.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-guanlu.ts`×3、`checks/repo/_selectors-check.ts`×1）；登记：否
- 文本一致性：一致

### 观象（guanlu_guanxiang）

- 管辂（guanlu） · `guanlu_guanxiang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你拼点时可选择用牌堆顶的牌拼点。
  - 引用：实现 5 处（`src/engine/game-actions/pindian.ts`×4、`src/engine/game-actions/guanlu-skills.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-guanlu.ts`×4、`checks/repo/_selectors-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（管辂）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 稽疑**（管辂）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 稽疑**（管辂）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **结算 · 稽疑**（管辂）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 稽疑**（管辂）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **留牌 · 稽疑**（管辂）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 观象**（管辂）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guanlu
```
