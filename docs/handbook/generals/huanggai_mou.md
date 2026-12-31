---
schema: 3
id: huanggai_mou
name: 谋黄盖
status: auto-draft
sourceHash: b5c2562b7078441b8d1f7a22494b946d5bbde7c7eb2baab9b9a4a0b7f06384ca
---

# 谋黄盖（huanggai_mou）

## 形态详情

- 技能组：谋黄盖（huanggai_mou）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`b5c2562b7078`
- 同族其他技能组（技能组不同，不合并）：[黄盖（huanggai）](../generals/huanggai.md)、[界黄盖（huanggai_jie）](../generals/huanggai_jie.md)

- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：谋（基武将：黄盖（huanggai））
- 技能：烈计（`huanggai_mou_lieji`）、趋舟（`huanggai_mou_quzhou`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 趋舟**：「趋舟」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 烈计（huanggai_mou_lieji）

- 谋黄盖（huanggai_mou） · `huanggai_mou_lieji`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用一张锦囊牌后，你可以令你手牌中的伤害牌本回合造成的伤害+1。
  - 引用：实现 1 处（`src/engine/game-actions/huanggai-mou-skills.ts`×1）；AI 2 处（`src/engine/ai-reference-variants.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-reference-96.ts`×1、`checks/engine/_checks-new-batch-1229.ts`×1）；登记：否
- 文本一致性：一致

### 趋舟（huanggai_mou_quzhou）

- 谋黄盖（huanggai_mou） · `huanggai_mou_quzhou`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以重复亮出牌堆顶的一张牌的流程直到亮出【杀】或存活角色数张。若最后亮出的为【杀】，则你使用之，否则你获得所有亮出的牌。
  - 引用：实现 1 处（`src/engine/game-actions/huanggai-mou-skills.ts`×1）；AI 2 处（`src/engine/ai-reference-variants.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-new-batch-1229.ts`×2、`checks/engine/ai-wiring-baseline.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋黄盖）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 烈计**（谋黄盖）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 趋舟**（谋黄盖）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 趋舟**（谋黄盖）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huanggai_mou
```
