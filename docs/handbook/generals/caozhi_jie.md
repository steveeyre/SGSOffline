---
schema: 3
id: caozhi_jie
name: 界曹植
status: auto-draft
sourceHash: 24fb980fc00fae2e0f1e2abe44be6f7d0f21fa0b456f3d02ce43692789f3e939
---

# 界曹植（caozhi_jie）

## 形态详情

- 技能组：界曹植（caozhi_jie）
- 定位：牌差 / 利用废牌
- 合并形态数：1
- 审校优先级：15（变体（界）；长文本技能：酒诗）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：10 条操作逻辑
- 本文件源哈希：`24fb980fc00f`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界曹植（caozhi_jie） | 3 / male / wei | `brawl` | 牌差 / 利用废牌 | 落英、酒诗、成章 | auto-draft |

### 界曹植（caozhi_jie）

- 定位：牌差 / 利用废牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 副标签：牌差/少弃牌、防御/团队保护
- 技能：落英（`caozhi_jie_luoying`）、酒诗（`caozhi_jie_jiushi`）、成章（`caozhi_jie_chengzhang`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/caozhi_jie.json`。

## 技能组与差异

### 落英（caozhi_luoying）

- 界曹植（caozhi_jie） · `caozhi_jie_luoying`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当其他角色的牌因判定或弃置而置入弃牌堆时，你可以获得之。
  - 引用：实现 9 处（`src/engine/game-actions/damage-triggers.ts`×3、`src/engine/general-meta.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-4.ts`×1、`checks/engine/_checks-spec-optional-6.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 酒诗（caozhi_jiushi）

- 界曹植（caozhi_jie） · `caozhi_jie_jiushi`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：①当你需要使用【酒】时，若你的武将牌正面朝上，你可以翻面，视为使用一张【酒】；②当你受到伤害后，若你的武将牌背面朝上且于受到此伤害时也背面朝上，你可以翻面并从牌堆中随机获得一张普通锦囊牌或延时锦囊牌。（修改后：②翻面后不再获得牌；③每当你翻面后，你从牌堆中随机获得一张普通锦囊牌或延时锦囊牌）
  - 引用：实现 6 处（`src/engine/game-actions/caomao-sp-skills.ts`×3、`src/engine/game-actions/damage-triggers.ts`×2、`src/engine/game-actions/respond-tail.ts`×1）；AI 2 处（`src/engine/ai-forecast.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-caomao-sp.ts`×4、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 成章（caozhi_chengzhang）

- 界曹植（caozhi_jie） · `caozhi_jie_chengzhang`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若你本局游戏造成与受到的伤害值之和不小于7，你回复1点体力并摸一张牌，然后修改“酒诗”。
  - 引用：实现 1 处（`src/engine/turn-start-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界·曹植技能介绍与玩法（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-detail-364.html)
- [2] [界曹植武将攻略（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mobile=no&mod=viewthread&tid=1738495)

### 落英

- 落英在其他角色的判定牌或弃置牌置入弃牌堆时触发，可捡回关键装备、锦囊和杀；自己回合内不要把闪、桃等关键防御牌白白弃掉。（来源：[1]）
- 落英获得的牌优先留作酒诗翻面和成章觉醒的素材，不要为了捡零散牌把手里的保命牌送出去。（来源：[1]）
- 落英、酒诗拿到的牌先留防御，血线安全后再把多余的牌投入进攻。（来源：[1]）
- 落英回收的牌优先保留输出向关键牌；酒诗是主要的出酒手段，实体酒和翻面机会不要同时浪费。（来源：[2]）

### 酒诗

- 正面朝上、需要使用【酒】时可翻面视为使用一张【酒】；翻面后背面朝上，本回合回合外防御下降，确认队友能接应、对方火力不足时再翻。（来源：[1]）
- 背面朝上受到伤害后可翻回正面，并按修改后的酒诗规则获得一张普通锦囊牌或延时锦囊牌；主动卖血翻面要算清血线，3血武将不宜连续吃伤害。（来源：[1]）
- 酒诗转化的是【酒】本身，没有实体酒牌时优先用此技能出酒；手里的实体酒留给无法翻面的危急时刻。（来源：[1]）
- 觉醒后回1点体力并摸1张牌，摸到的锦囊优先留给爆发回合；觉醒后酒诗改为任何翻面都摸锦囊，翻面收益提高，可更主动地使用酒诗。（来源：[1]）
- 酒诗翻面后处于背面朝上，掉血才能翻回；翻面前后要想清楚回合内的爆发和回合外的防御衔接，别翻完被集火。（来源：[2]）

### 成章为觉醒技

- 准备阶段看本局造成与受到伤害之和≥7，可适度参与输出、承接可控卖血加快觉醒；残血被集火时不要硬凑觉醒条件。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界曹植）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 落英**（界曹植）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 落英**（界曹植）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 落英**（界曹植）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **时机 · 酒诗**（界曹植）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 酒诗**（界曹植）：翻面会跳过下个回合行动：只有收益足够大或落后搏命时考虑。
- **结算 · 酒诗**（界曹植）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 成章**（界曹植）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **回复 · 成章**（界曹植）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caozhi_jie
```
