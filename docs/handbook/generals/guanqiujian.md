---
schema: 3
id: guanqiujian
name: 毌丘俭
status: auto-draft
sourceHash: 764096c0576dee524ac3495c0f5360554430d82342aee966a49472f13cbb0dd9
---

# 毌丘俭（guanqiujian）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：毌丘俭（guanqiujian）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`764096c0576d`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/guanqiujian.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 毌丘俭（guanqiujian） | 4 / male / wei | `brawl` | 控制 / 减少手牌 | 征荣、鸿举 | auto-draft |

## 技能组与差异

### 征荣（guanqiujian_zhengrong）

- 毌丘俭（guanqiujian） · `guanqiujian_zhengrong`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用伤害牌指定目标后，你可以将其中一名手牌数不小于你的目标角色的一张牌置于你的武将牌上，称为“荣”。
  - 引用：实现 7 处（`src/engine/game-actions/guanqiujian-skills.ts`×3、`src/engine/game-actions/card-play.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×2）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-4b.ts`×3）；登记：否
- 文本一致性：一致

### 鸿举（guanqiujian_hongju）

- 毌丘俭（guanqiujian） · `guanqiujian_hongju`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若“荣”数不小于3且有角色已死亡，你摸等同于“荣”数张牌，且可以用若干张手牌替换等量的“荣”，然后你减少1点体力上限并获得技能“清侧”。
  - 引用：实现 7 处（`src/engine/game-actions/respond-target-pick.ts`×2、`src/engine/turn-start-phase.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 5 个文件）；AI 3 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/ai-taunt.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-skills-4b.ts`×6、`checks/repo/_skill-polarity-check.ts`×1）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 征荣：使用伤害牌指定目标后，可将其中一名手牌数不小于你的目标角色的一张牌置于武将牌上称为“荣”；优先拿手牌多的敌方核心，攒“荣”为觉醒做准备。
- 鸿举：觉醒技，准备阶段若“荣”≥3且场上有角色已死亡，摸等同“荣”数张牌，可用若干张手牌替换等量“荣”，减1点体力上限并获得清侧。
- 清侧：出牌阶段移去一张“荣”，然后弃置场上一张牌；优先拆敌方装备区牌与判定区延时锦囊，觉醒前注意不要拉太多仇恨被集火。
- 觉醒前靠征荣边输出边拆迁，平稳攒满3个“荣”；觉醒后清侧拆牌配合征荣迅速拉大牌差，注意自身容易被集火。

来源：[毌丘俭攻略（征荣/鸿举/清侧）（站点：三国杀移动版官网攻略中心）](https://www.sanguosha.cn/pc/guide-info-120.html)、[三国杀:毌丘俭 武将词条（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E6%AF%8C%E4%B8%98%E4%BF%AD)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（毌丘俭）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 征荣**（毌丘俭）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 鸿举**（毌丘俭）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 通用逻辑

- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。

## 形态详情

### 毌丘俭（guanqiujian）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：征荣（`guanqiujian_zhengrong`）、鸿举（`guanqiujian_hongju`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guanqiujian
```
