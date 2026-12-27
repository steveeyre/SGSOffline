---
schema: 3
id: liufeng_jie
name: 界刘封
status: auto-draft
sourceHash: af78f0084d7ee1463f83d1e1a3e476f6c01301bd84fecde18f3672273d52e9b1
---

# 界刘封（liufeng_jie）

## 形态详情

- 技能组：界刘封（liufeng_jie）
- 定位：控制 / 控制距离
- 合并形态数：1
- 审校优先级：11（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`af78f0084d7e`
- 同族其他技能组（技能组不同，不合并）：[SP刘封（liufeng_sp）](../generals/liufeng_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界刘封（liufeng_jie） | 4 / male / shu | `brawl` | 控制 / 控制距离 | 陷嗣、侵凌 | auto-draft |

### 界刘封（liufeng_jie）

- 定位：控制 / 控制距离
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：陷嗣（`liufeng_xiansi`）、侵凌（`liufeng_qinling`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/liufeng_jie.json`。

## 技能组与差异

### 陷嗣（liufeng_xiansi）

- 界刘封（liufeng_jie） · `liufeng_xiansi`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：①准备阶段，你可以将至多两名角色的各一张牌置于你的武将牌上，称为“逆”；②其他角色可以移去两张“逆”，视为对你使用一张【杀】。
  - 引用：实现 10 处（`src/engine/turn-start-phase.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 8 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-40.ts`×2、`checks/engine/_checks-skills-1.ts`×1）；登记：否
- 文本一致性：一致

### 侵凌（liufeng_qinling）

- 界刘封（liufeng_jie） · `liufeng_qinling`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每回合限一次，你可以弃置一张牌，视为使用一张【杀】。若此【杀】造成了伤害，你摸一张牌，否则将你弃置的牌置为“逆”。
  - 引用：实现 3 处（`src/engine/game-actions/skill-use.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 6 处（`src/engine/local-ai-play.ts`×3、`src/engine/ai-forecast.ts`×1、`src/engine/ai-memory.ts`×1 等 4 个文件）；检查 7 处（`checks/engine/_checks-skills-27.ts`×4、`checks/engine/_checks-skills-2b.ts`×2、`checks/repo/_selectors-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界刘封技能浅析丨孟达巧施连环计，刘封误上断头台（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&ordertype=1&tid=2442206)
- [2] [《三国杀OL互通版》角色攻略：界刘封技能浅析（站点：高手游）](https://www.gaoshouyou.com/zhuanqu/995550.html)
- [3] [界刘封武将体验分析（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?action=printable&mobile=no&mod=viewthread&tid=2251703)

### 陷嗣转化优先级

- 准备阶段将至多两名角色的各一张牌置于武将牌上称为“逆”；优先拿敌方武器、防具与关键手牌，判定区的牌不能拿；可一名角色拿两张，也可两名各一张。逆为明牌，会被敌人凑两张当杀打你，残局注意逆的数量。（来源：[1]）

### 侵凌使用时机

- 每回合限一次，需要使用【杀】时弃一张牌转化；此杀造成伤害则摸一张牌，没打中则把弃置的牌置为“逆”，等于不断杀但多给敌人一张逆；侵凌转化的杀计入回合内杀次数，已出过真杀后注意次数上限。（来源：[1]）

### 侵凌转化优先级

- 优先弃冗余小牌、冗余装备；转化出的杀为无色杀，可无视仁王盾；不要把关键手牌或防御牌当素材弃掉。（来源：[1]）

### 陷嗣

- 陷嗣连续执行两次放牌效果，可先点一名角色一张牌再点取消，或再点第二名角色；对牌的破坏力集中在拆敌方进攻装备，限制其攻击范围。（来源：[2]）

### 侵凌

- 侵凌保证不断杀，无色杀可过仁王盾；缺点是该杀计入次数，若本回合真杀已用完，侵凌也无法再打出第二刀，爆发回合先规划好出杀顺序。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界刘封）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 陷嗣**（界刘封）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **结算 · 陷嗣**（界刘封）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 侵凌**（界刘封）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 侵凌**（界刘封）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 侵凌**（界刘封）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 侵凌**（界刘封）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liufeng_jie
```
