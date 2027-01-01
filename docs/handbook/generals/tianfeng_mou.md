---
schema: 3
id: tianfeng_mou
name: 谋田丰
status: auto-draft
sourceHash: 9065aa60831c808dbf9256a33392d4d68fb576fb63b3aef2cc6942f6801fb4f1
---

# 谋田丰（tianfeng_mou）

## 形态详情

- 技能组：谋田丰（tianfeng_mou）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：13（变体（谋）；长文本技能：执谏）
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`9065aa60831c`
- 同族其他技能组（技能组不同，不合并）：[势田丰（tianfeng_shi）](../generals/tianfeng_shi.md)、[田丰（tianfeng）](../generals/tianfeng.md)

- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：谋（基武将：田丰（tianfeng））
- 技能：执谏（`tianfeng_mou_zhijian`）、效竭（`tianfeng_mou_xiaojie`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：谋田丰 的子流派是「特殊辅助」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **给牌目标 · 执谏**：「执谏」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **发动时机 · 执谏**：「执谏」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **转化优先级 · 效竭**：「效竭」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **补牌分配 · 效竭**：「效竭」补牌后的资源分配：优先给谁、自己留多少防御？

## 技能组与差异

### 执谏（tianfeng_mou_zhijian）

- 谋田丰（tianfeng_mou） · `tianfeng_mou_zhijian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以摸3-X张牌并交给一名其他角色一张牌，此牌称为“谏”至其下个回合结束时或其使用了“谏”。然后若其使用的下一张牌不为“谏”，你可再对其发动此技能（X为此技能本回合此前已发动次数）。
  - 引用：实现 1 处（`src/engine/game-actions/mou-new-batch-skills.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-mou-new-batch.ts`×2）；登记：否
- 文本一致性：一致

### 效竭（tianfeng_mou_xiaojie）

- 谋田丰（tianfeng_mou） · `tianfeng_mou_xiaojie`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为【杀】的目标后，你可令你不可响应之。若如此做，你于此【杀】结算完毕后，视为使用你使用的上一张普通锦囊牌或摸一张牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/mou-new-batch-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-mou-new-batch.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋田丰）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 执谏**（谋田丰）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 执谏**（谋田丰）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 效竭**（谋田丰）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 效竭**（谋田丰）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=tianfeng_mou
```
