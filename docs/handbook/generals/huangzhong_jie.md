---
schema: 3
id: huangzhong_jie
name: 界黄忠
status: auto-draft
sourceHash: 0e45d7367071028a806d0b0e8447a0459493e62d869b6b492df327c2830a16ed
---

# 界黄忠（huangzhong_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界黄忠（huangzhong_jie）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：9（变体（界）；长文本技能：烈弓）
- 需作者确认：无必须确认项（基础口径已内化）
- 本文件源哈希：`0e45d7367071`
- 同族其他技能组（技能组不同，不合并）：[闪黄忠（huangzhong_shan）](../generals/huangzhong_shan.md)

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/huangzhong_jie.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界黄忠（huangzhong_jie） | 4 / male / shu | `brawl` | 菜刀 / 强中 | 烈弓 | auto-draft |

## 技能组与差异

### 烈弓（huangzhong_liegong）

- 界黄忠（huangzhong_jie） · `huangzhong_liegong`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：①你对你计算与其距离不大于【杀】的点数的其他角色使用此【杀】无距离限制；②当你使用【杀】指定一名角色为目标后，你可以执行符合条件的项：1.若你的手牌数不小于其，其不能使用【闪】响应此【杀】；2.若你的体力值不大于其，此【杀】对其造成的伤害+1。
  - 引用：实现 5 处（`src/engine/game-actions/card-play.ts`×3、`src/engine/game-actions/options.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-7.ts`×3、`checks/engine/_checks-engine-rules.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界黄忠）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 烈弓**（界黄忠）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **目标 · 烈弓**（界黄忠）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 烈弓**（界黄忠）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。

## 形态详情

### 界黄忠（huangzhong_jie）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：烈弓（`huangzhong_liegong`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huangzhong_jie
```
