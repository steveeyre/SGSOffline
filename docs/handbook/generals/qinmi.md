---
schema: 3
id: qinmi
name: 秦宓
status: auto-draft
sourceHash: cb5c7b2e870b4779881e4f8d55afb38ec129723041d8744d92cc51e56a25fc9a
---

# 秦宓（qinmi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：秦宓（qinmi）
- 定位：防御 / 团队防御
- 合并形态数：1
- 审校优先级：11（无检查引用：专对）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`cb5c7b2e870b`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **判定与控顶 · 谏征**：「谏征」的判定/控顶策略：什么时候改判或控顶，哪些判定值得交牌？
- [ ] **转化优先级 · 天辩**：「天辩」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 秦宓（qinmi） | 3 / male / shu | `brawl` | 防御 / 团队防御 | 谏征、专对、天辩 | auto-draft |

## 技能组与差异

### 谏征（qinmi_jianzheng）

- 秦宓（qinmi） · `qinmi_jianzheng`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当其他角色使用【杀】指定目标时，若你在其攻击范围内且你不是目标，你可以将一张手牌置于牌堆顶，取消所有目标，然后若此【杀】不为黑色，你成为目标。
  - 引用：实现 8 处（`src/engine/game-actions/card-play-tail.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 7 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-zero-assert.ts`×5）；登记：否
- 文本一致性：一致

### 专对（qinmi_zhuandui）

- 秦宓（qinmi） · `qinmi_zhuandui`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】指定其他角色为目标后/成为其他角色使用【杀】的目标后，你可以与其拼点，若你赢，其不能使用【闪】响应此【杀】/此【杀】对你无效。
  - 引用：实现 3 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 天辩（qinmi_tianbian）

- 秦宓（qinmi） · `qinmi_tianbian`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：①当你拼点时，你可以改为用牌堆顶的一张牌拼点；②当你的拼点牌亮出后，若花色为♥，则点数视为K。
  - 引用：实现 12 处（`src/engine/game-actions/pindian.ts`×4、`src/engine/general-meta.ts`×4、`src/engine/game-actions/respond-skill-activate.ts`×2 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-zero-assert.ts`×3）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（秦宓）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 谏征**（秦宓）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **目标 · 谏征**（秦宓）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 谏征**（秦宓）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 专对**（秦宓）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **边界 · 专对**（秦宓）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 天辩**（秦宓）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 天辩**（秦宓）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 天辩**（秦宓）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **留牌 · 天辩**（秦宓）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 通用逻辑

- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。

## 形态详情

### 秦宓（qinmi）

- 定位：防御 / 团队防御
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：谏征（`qinmi_jianzheng`）、专对（`qinmi_zhuandui`）、天辩（`qinmi_tianbian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=qinmi
```
