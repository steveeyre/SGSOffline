---
schema: 3
id: dengai_sp
name: SP邓艾
status: auto-draft
sourceHash: f3fd9aa08975e4503eeeb5ed8245a944d7157ce2ac767711a55fb41c135ccada
---

# SP邓艾（dengai_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP邓艾（dengai_sp）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：5（变体（SP））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`f3fd9aa08975`
- 同族其他技能组（技能组不同，不合并）：[界邓艾（dengai）](../generals/dengai.md)、[闪邓艾（dengai_shan）](../generals/dengai_shan.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/dengai_sp.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP邓艾（dengai_sp） | 6 / male / wei | `brawl` | 防御 / 肉盾 | 军屯 | auto-draft |

## 技能组与差异

### 军屯（dengai_sp_juntun）

- SP邓艾（dengai_sp） · `dengai_sp_juntun`（锁定技（locked）；弃牌阶段（on_discard））
  - 权威描述：锁定技，当你一回合失去共至少 X 张牌后（X 为你体力上限与额定摸牌数之差，X 须为正），你将额定摸牌数调整为 X，体力上限 +1，本回合不能使用牌。
  - 引用：实现 1 处（`src/engine/game-actions/dengai-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-dengai-sp.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP邓艾）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **机制 · 军屯**（SP邓艾）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### SP邓艾（dengai_sp）

- 定位：防御 / 肉盾
- 体力/性别/势力：6 / male / wei
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 技能：军屯（`dengai_sp_juntun`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dengai_sp
```
