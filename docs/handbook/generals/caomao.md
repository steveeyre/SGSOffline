---
schema: 3
id: caomao
name: 曹髦
status: auto-draft
sourceHash: 2d51a758b71baa26642e381c6c4119217e98bd3e861ebe2368a6d05f1fb0d2b3
guideCovers: ["卖血安全线·潜龙","转化优先级·忿肆","使用时机·决讨","补牌分配·助势"]
---

# 曹髦（caomao）

## 形态详情

- 技能组：曹髦（caomao）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：18（主公技模式差异）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`2d51a758b71b`
- 同族其他技能组（技能组不同，不合并）：[SP曹髦（caomao_sp）](../generals/caomao_sp.md)

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：潜龙（`caomao_qianlong`）、忿肆（`caomao_fensi`）、决讨（`caomao_juetao`）、助势（`caomao_zhushi`）
- 审校状态：auto-draft

## 技能组与差异

### 潜龙（caomao_qianlong）

- 曹髦（caomao） · `caomao_qianlong`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，你可以亮出牌堆顶的三张牌，获得其中的任意张牌（至多为你已损失的体力值数张），然后将剩余的牌以任意顺序置于牌堆底。
  - 引用：实现 5 处（`src/engine/game-actions/caomao-skills.ts`×2、`src/engine/game-actions/skill-asks.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 2 处（`src/engine/ai-damage.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-core.ts`×3、`checks/engine/_checks-skills-1b.ts`×2、`checks/engine/_checks-spec-optional-27.ts`×2）；登记：否
- 文本一致性：一致

### 忿肆（caomao_fensi）

- 曹髦（caomao） · `caomao_fensi`（锁定技（locked）；回合开始时（on_turn_start））
  - 权威描述：锁定技，准备阶段，你对一名体力值不小于你的角色造成1点伤害。若该角色不为你，其视为对你使用一张【杀】。
  - 引用：实现 4 处（`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/hand-tendency.ts`×1、`src/engine/turn-start-phase.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-offense-2.ts`×3、`checks/engine/_checks-skills-1b.ts`×1）；登记：否
- 文本一致性：一致

### 决讨（caomao_juetao）

- 曹髦（caomao） · `caomao_juetao`（限定技（limited）；on_action_start）
  - 权威描述：限定技，出牌阶段开始时，若你的体力值为1，你可以选择一名角色，依次使用牌堆底的牌直到不能使用为止（只能指定你或该角色为目标）。
  - 引用：实现 7 处（`src/engine/game-actions/skill-asks.ts`×3、`src/engine/turn-action-phase.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 3 处（`src/engine/ai-respond-branches.ts`×1、`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-skills-1b.ts`×3、`checks/engine/_checks-spec-optional-27.ts`×3、`checks/engine/_checks-brawl-offense-2.ts`×1）；登记：否
- 文本一致性：一致

### 助势（caomao_zhushi）

- 曹髦（caomao） · `caomao_zhushi`（被动技（passive）；on_hp_changed；主公技）
  - 权威描述：主公技，每名其他魏势力的角色的回合限一次，当该角色回复体力时，其可以令你摸一张牌。
  - 引用：实现 5 处（`src/engine/game-actions/lord-more-skills.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-state.ts`×3、`checks/engine/_checks-brawl-offense-37.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀十周年武将技能评析 - 曹髦（哔哩哔哩）](https://www.bilibili.com/read/cv18087643/)
- [2] [曹髦排位打法与道心运营（三国杀咸话）](https://xhgame.sanguosha.cn/detail.html?id=13416663)

### 潜龙

- 受伤后亮牌堆顶3张，获得其中至多X张（X为已损失体力值），其余任意顺序放牌堆底；受伤越重拿得越多，不用全拿，可把多余输出/废牌控底留给决讨或干扰牌堆底。（来源：[1]）
- **卖血安全线**：3血，最多接受卖1血换节奏，别连续卖到1血被集火；留闪/桃，没桃时不要为了潜龙硬吃伤害。（来源：[1]）

### 忿肆

- 准备阶段锁定，对一名体力值不小于你的角色造成1点伤害；若目标不是你，其视为对你使用一张杀。可主动选择自己卖血（自己体力≥自己时）压到1血或触发潜龙，也可打敌人强命；被乐跳过准备阶段不触发。（来源：[1]）

### 决讨

- 限定技，出牌阶段开始时若体力值为1，选择一名角色后依次使用牌堆底牌直到不能使用（只能指定你或该角色）。发动前用潜龙把杀/拆等可用牌控底；常见联动是2血回合开始用忿肆打自己到1血再开大。若牌堆底第一张不能使用，会直接结束/无法询问，别把关键底牌洗乱。（来源：[1]）

### 助势

- 主公技，每名其他魏势力角色回合限一次，其回复体力后可令你摸1；无主公位模式不生效。（来源：[1]）

### 其他要点

- 若对局中存在道心/进阶技能版本：优先靠造成伤害与获得牌叠道心，清正弃自己最扎堆花色、拆目标最多花色；卡距离时优先留过河拆桥/顺手牵羊拆+1马。（来源：[2]）
- 手牌不要打空，回合外至少留1张闪；起手无杀时用南蛮、万箭、决斗、火攻等锦囊找伤害。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（曹髦）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 潜龙**（曹髦）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **机制 · 忿肆**（曹髦）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 忿肆**（曹髦）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 决讨**（曹髦）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 决讨**（曹髦）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 决讨**（曹髦）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **时机 · 助势**（曹髦）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 助势**（曹髦）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **回复 · 助势**（曹髦）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **模式 · 助势**（曹髦）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caomao
```
