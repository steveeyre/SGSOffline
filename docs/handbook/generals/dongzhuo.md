---
schema: 3
id: dongzhuo
name: 界董卓
status: auto-draft
sourceHash: 892d52fc911e50162c981d7b4de1e8f2b26a96bd81376cf570645e3c60a13590
---

# 界董卓（dongzhuo）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界董卓（dongzhuo）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：17（变体（界）；主公技模式差异）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`892d52fc911e`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/dongzhuo.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界董卓（dongzhuo） | 8 / male / qun | `brawl` | 防御 / 肉盾 | 酒色、横征、崩坏、暴虐 | auto-draft |

## 技能组与差异

### 酒色（dongzhuo_jiuse）

- 界董卓（dongzhuo） · `dongzhuo_jiuse`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可以将一张手牌或一名女性角色装备区里的一张牌当【酒】使用。
  - 引用：实现 3 处（`src/engine/game-actions/card-play-tail.ts`×1、`src/engine/game-actions/skill-use.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-forecast.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-core.ts`×3）；登记：否
- 文本一致性：一致

### 横征（dongzhuo_hengzheng）

- 界董卓（dongzhuo） · `dongzhuo_hengzheng`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段，若你没有手牌或体力值为1，你可以放弃摸牌，改为获得每名其他角色区域内的一张牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/dongzhuo-jie-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-core.ts`×3）；登记：否
- 文本一致性：一致

### 崩坏（dongzhuo_banghuai）

- 界董卓（dongzhuo） · `dongzhuo_banghuai`（锁定技（locked）；回合结束时（on_turn_end））
  - 权威描述：锁定技，结束阶段，若你不是全场体力值最低的角色，你选择一项：1.失去1点体力；2.减1点体力上限。
  - 引用：实现 3 处（`src/engine/turn-end-phase.ts`×2、`src/engine/game-actions/options.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-core.ts`×2）；登记：否
- 文本一致性：一致

### 暴虐（dongzhuo_baonue）

- 界董卓（dongzhuo） · `dongzhuo_baonue`（被动技（passive）；on_damage_dealt；主公技）
  - 权威描述：主公技，当其他群势力角色造成伤害后，其可以进行一次判定，若结果为♠️，你回复1点体力。
  - 引用：实现 4 处（`src/engine/game-actions/lord-more-skills.ts`×4）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-state.ts`×2）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 崩坏是锁定技：结束阶段若你不是全场体力值最低的角色，必须选择失去1点体力或减1点体力上限；高上限董卓优先扣体力、保留体力上限，给暴虐回血留空间。
- 不要在多人存活、自己明显不是最低血的局面硬吃伤害拖到结束阶段；回合内主动打伤害、控场，避免连续崩坏失血。
- 酒色可将一张手牌或女性角色装备区里的一张牌当【酒】；酒杀命中能加快压血、延缓崩坏压力，但别为此把防御牌打光。
- 横征：摸牌阶段若无手牌或体力为1，可放弃摸牌改为获得每名其他角色区域内一张牌；空城/残血时开横征补资源，先看清敌我装备与手牌位置。
- 暴虐为主公技：其他群势力角色造成伤害后判定，若为黑桃你回复1点体力；配合群势力队友续航，非主公局该技能不生效。
- 董卓身板高但时间越久越脆弱，前期要利用高血量主动进攻，不要龟缩等崩坏慢慢磨血。
- 崩坏扣上限还是扣体力按场面选：后期需要靠体力上限扛伤时优先失体力；血线健康时可减上限、保留手牌。

来源：[董卓技能规则解析（站点：萌娘百科）](https://mzh.moegirl.tw/%E4%B8%89%E5%9B%BD%E6%9D%80:%E8%91%A3%E5%8D%93)、[界董卓攻略点评（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/guide-info-99.html)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界董卓）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 酒色**（界董卓）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 横征**（界董卓）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **机制 · 崩坏**（界董卓）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 崩坏**（界董卓）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **时机 · 暴虐**（界董卓）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 暴虐**（界董卓）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **回复 · 暴虐**（界董卓）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **模式 · 暴虐**（界董卓）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [模式与主公技](../common/mode-commander.md)：模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界董卓（dongzhuo）

- 定位：防御 / 肉盾
- 体力/性别/势力：8 / male / qun
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：酒色（`dongzhuo_jiuse`）、横征（`dongzhuo_hengzheng`）、崩坏（`dongzhuo_banghuai`）、暴虐（`dongzhuo_baonue`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dongzhuo
```
