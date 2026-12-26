---
schema: 3
id: zhupeilan
name: 朱佩兰
status: auto-draft
sourceHash: 55a297c591ada76f2da4c4b7aae1164d7e4bec346ea5f48eddaa50d4b9a12ffb
---

# 朱佩兰（zhupeilan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：朱佩兰（zhupeilan）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：6
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`55a297c591ad`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 痛悼**：「痛悼」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 朱佩兰（zhupeilan） | 3 / female / wu | `brawl` | 防御 / 团队保护 | 辞虑、痛悼 | auto-draft |

## 技能组与差异

### 辞虑（zhupeilan_cilv）

- 朱佩兰（zhupeilan） · `zhupeilan_cilv`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为普通锦囊牌的目标后，你可以摸此技能剩余选项数张牌，然后若你的手牌数大于体力上限，你选择一项并移除之：1.令此牌对你无效；2.防止此牌造成的伤害；3.于此牌结算结束后获得之。
  - 引用：实现 1 处（`src/engine/game-actions/zhugeguo-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

### 痛悼（zhupeilan_tongdao）

- 朱佩兰（zhupeilan） · `zhupeilan_tongdao`（限定技（limited）；濒死时（on_dying））
  - 权威描述：限定技，当你处于濒死状态时，你可以令一名角色重置其当前武将牌上的技能；若该角色不为你，你将体力值回复至与其相同。
  - 引用：实现 1 处（`src/engine/game-actions/zhugeguo-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（朱佩兰）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 辞虑**（朱佩兰）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **边界 · 辞虑**（朱佩兰）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 痛悼**（朱佩兰）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 痛悼**（朱佩兰）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 痛悼**（朱佩兰）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **回复 · 痛悼**（朱佩兰）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 朱佩兰（zhupeilan）

- 定位：防御 / 团队保护
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：无
- 技能：辞虑（`zhupeilan_cilv`）、痛悼（`zhupeilan_tongdao`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhupeilan
```
