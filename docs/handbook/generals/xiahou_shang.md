---
schema: 3
id: xiahou_shang
name: 夏侯尚
status: auto-draft
sourceHash: 3e4d4bd5db5eb5ffc9dabcafe6160d2e1ac0577acb756a0654dd747a7db17331
---

# 夏侯尚（xiahou_shang）

## 形态详情

- 技能组：夏侯尚（xiahou_shang）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：6（长文本技能：问锋）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`3e4d4bd5db5e`

- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：问锋（`xiahoushang_wenfeng`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 问锋**：「问锋」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 问锋**：「问锋」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 技能组与差异

### 问锋（xiahoushang_wenfeng）

- 夏侯尚（xiahou_shang） · `xiahoushang_wenfeng`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可令任意名其他角色各猜测你的手牌中是否有【杀】。然后你展示手牌，若你的手牌中：有【杀】，当你于此阶段内使用【杀】选择目标后，你令所有选择“否”的角色也成为此【杀】的目标；没有【杀】，你弃置所有选择“是”的角色的各一张牌。你摸 X 张牌（X 为猜错的角色数）
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/pangyu-xiahoushang-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-pang-yu-xiahou-shang.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（夏侯尚）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 问锋**（夏侯尚）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 问锋**（夏侯尚）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 问锋**（夏侯尚）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xiahou_shang
```
