---
schema: 3
id: lukang_shan
name: 闪陆抗
status: auto-draft
sourceHash: 2ce53ad3683b2fcdd5da57fb24a9c55fb064af0abdb47ead212d9d8c02564ac7
---

# 闪陆抗（lukang_shan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：闪陆抗（lukang_shan）
- 定位：牌差 / 装备牌差
- 合并形态数：1
- 审校优先级：9（变体（闪））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`2ce53ad3683b`
- 同族其他技能组（技能组不同，不合并）：[陆抗（lukang）](../generals/lukang.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 筑围**：「筑围」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 筑围**：「筑围」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **发动时机 · 匡谏**：「匡谏」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 闪陆抗（lukang_shan） | 4 / male / wu | `brawl` | 牌差 / 装备牌差 | 筑围、匡谏 | auto-draft |

## 技能组与差异

### 筑围（lukang_shan_zhuwei）

- 闪陆抗（lukang_shan） · `lukang_shan_zhuwei`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次或其他角色使用牌指定多个目标后，你可以移动场上一张装备牌，然后你可以令一名攻击范围内的角色数变为0的角色失去2点体力。
  - 引用：实现 1 处（`src/engine/game-actions/lukang-shan-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 匡谏（lukang_shan_kuangjian）

- 闪陆抗（lukang_shan） · `lukang_shan_kuangjian`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以将一张装备牌当任意基本牌使用（无次数限制），结算后若此牌目标为其他角色：其使用弃牌堆中的此装备牌；不为其他角色：当前回合角色使用的下一张牌可额外指定你为目标。
  - 引用：实现 1 处（`src/engine/game-actions/lukang-shan-skills.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪陆抗）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **目标**（闪陆抗）：拆装备标签：优先拆掉能改变距离/防御/爆发的关键装备。
- **时机 · 筑围**（闪陆抗）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 筑围**（闪陆抗）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 筑围**（闪陆抗）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **目标 · 筑围**（闪陆抗）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 匡谏**（闪陆抗）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 闪陆抗（lukang_shan）

- 定位：牌差 / 装备牌差
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：闪（基武将：陆抗（lukang））
- 副标签：拆装备
- 技能：筑围（`lukang_shan_zhuwei`）、匡谏（`lukang_shan_kuangjian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lukang_shan
```
