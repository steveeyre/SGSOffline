---
schema: 3
id: zhangte
name: 张特
status: auto-draft
sourceHash: 404e2721180d2c63b5824eae42e61109e22d628e963289f15dd44ee2c8d23790
---

# 张特（zhangte）

## 形态详情

- 技能组：张特（zhangte）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：12（长文本技能：缮垣）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`404e2721180d`

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：诳城（`zhangte_kuangcheng`）、量资（`zhangte_liangzi`）、缮垣（`zhangte_shanyuan`）
- 审校状态：auto-draft

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 诳城**：「诳城」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **发动时机 · 量资**：「量资」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 量资**：「量资」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **发动时机 · 缮垣**：「缮垣」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 技能组与差异

### 诳城（zhangte_kuangcheng）

- 张特（zhangte） · `zhangte_kuangcheng`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到其他角色对你造成的伤害时，你可以令其观看你若干张手牌并令其选择一项：1.获得这些牌中的一张，防止此伤害，然后本阶段你不能再对其发动此技能；2.交给你一张与这些牌类别均不同的牌。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/zhangte-skills.ts`×1）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-brawl-offense-78.ts`×5、`checks/engine/_checks-zhangte-pangtong-mou-20261226.ts`×2）；登记：否
- 文本一致性：一致

### 量资（zhangte_liangzi）

- 张特（zhangte） · `zhangte_liangzi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以弃置一张手牌，随机获得此牌类别外的牌各一张。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/zhangte-skills.ts`×1）；AI 6 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-brawl-offense-78.ts`×3、`checks/engine/_checks-zhangte-pangtong-mou-20261226.ts`×3、`checks/engine/ai-wiring-baseline.ts`×2）；登记：否
- 文本一致性：一致

### 缮垣（zhangte_shanyuan）

- 张特（zhangte） · `zhangte_shanyuan`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：若你手中：锦囊牌最多，你使用非伤害牌指定唯一目标后，可对其造成1点伤害；装备牌最多，你使用基本或普通锦囊牌可以指定攻击范围内所有角色为目标；基本牌最多，你可以将两张手牌当【顺手牵羊】使用（不能使用本回合此前发动本技能时已用过的花色）。
  - 引用：实现 4 处（`src/engine/activation-preselect.ts`×2、`src/engine/game-actions/zhangte-skills.ts`×1、`src/engine/game-state.ts`×1）；AI 7 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-respond-targets.ts`×1 等 4 个文件）；检查 8 处（`checks/engine/_checks-brawl-offense-78.ts`×4、`checks/engine/_checks-zhangte-pangtong-mou-20261226.ts`×4）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张特）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 诳城**（张特）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **边界 · 诳城**（张特）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。
- **时机 · 量资**（张特）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 量资**（张特）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 量资**（张特）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 缮垣**（张特）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **目标 · 缮垣**（张特）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 缮垣**（张特）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangte
```
