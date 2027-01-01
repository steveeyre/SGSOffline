---
schema: 3
id: lusu_sp
name: SP鲁肃
status: auto-draft
sourceHash: 1b269540ded4537db2025a6774c5e67cea0c7bbc7a661bad2ba3bd94466ecf28
---

# SP鲁肃（lusu_sp）

## 形态详情

- 技能组：SP鲁肃（lusu_sp）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：11（变体（SP））
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`1b269540ded4`
- 同族其他技能组（技能组不同，不合并）：[界鲁肃（lusu_jie）](../generals/lusu_jie.md)、[谋鲁肃（lusu_mou）](../generals/lusu_mou.md)、[神鲁肃（lusu_shen）](../generals/lusu_shen.md)

- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：赈济（`lusu_sp_zhenji`）、盟谟（`lusu_sp_mengmo`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：SP鲁肃 的子流派是「特殊辅助」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **转化优先级 · 赈济**：「赈济」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 赈济**：「赈济」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **转化优先级 · 盟谟**：「盟谟」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 盟谟**：「盟谟」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 赈济（lusu_sp_zhenji）

- SP鲁肃（lusu_sp） · `lusu_sp_zhenji`（主动技（active）；摸牌阶段（on_draw_cards））
  - 权威描述：你可以跳过摸牌阶段并视为使用一张【五谷丰登】，若如此做，之结算结束后，你可以获得于本回合置入弃牌堆的所有牌。
  - 引用：实现 1 处（`src/engine/game-actions/lusu-sp-skills.ts`×1）；AI 2 处（`src/engine/ai-reference-variants.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-reference-96.ts`×2）；登记：否
- 文本一致性：一致

### 盟谟（lusu_sp_mengmo）

- SP鲁肃（lusu_sp） · `lusu_sp_mengmo`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以将手牌弃至与一名其他角色等量，视为使用一张【无懈可击】并与其交换区域内的牌。
  - 引用：实现 4 处（`src/engine/game-actions/respond-batch.ts`×2、`src/engine/card-utils.ts`×1、`src/engine/game-actions/lusu-sp-skills.ts`×1）；AI 5 处（`src/engine/local-ai.ts`×4、`src/engine/ai-reference-variants.ts`×1）；检查 1 处（`checks/engine/_checks-ai.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP鲁肃）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 赈济**（SP鲁肃）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **结算 · 赈济**（SP鲁肃）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 盟谟**（SP鲁肃）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **结算 · 盟谟**（SP鲁肃）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lusu_sp
```
