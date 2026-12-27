---
schema: 3
id: sunshangxiang_sp
name: SP孙尚香
status: auto-draft
sourceHash: 1f79951f7581b2e75325cab1dd2e8abfc14237c5a3d60ad901946624ba4ffb31
---

# SP孙尚香（sunshangxiang_sp）

## 形态详情

- 技能组：SP孙尚香（sunshangxiang_sp）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：10（变体（SP）；无检查引用：返乡）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`1f79951f7581`
- 同族其他技能组（技能组不同，不合并）：[孙尚香 / 界孙尚香（sunshangxiang）](../generals/sunshangxiang&sunshangxiang_jie.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP孙尚香（sunshangxiang_sp） | 3 / female / shu | `balance_ext`、`brawl` | 辅助 / 条件补牌 | 良助、返乡 | auto-draft |

### SP孙尚香（sunshangxiang_sp）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / female / shu
- 将池：`balance_ext`、`brawl`
- 变体关系：SP（基武将：孙尚香（sunshangxiang））
- 技能：良助（`sp_sunshangxiang_liangzhu`）、返乡（`sp_sunshangxiang_fanxiang`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/sunshangxiang_sp.json`。

## 技能组与差异

### 良助（sp_sunshangxiang_liangzhu）

- SP孙尚香（sunshangxiang_sp） · `sp_sunshangxiang_liangzhu`（被动技（passive）；on_hp_changed）
  - 权威描述：当一名角色于其出牌阶段内回复体力后，你可以选择一项：1.摸一张牌；2.令其摸两张牌。
  - 引用：实现 7 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/options.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-skills-1b.ts`×5、`checks/engine/_checks-spec-optional-23.ts`×2）；登记：否
- 文本一致性：一致

### 返乡（sp_sunshangxiang_fanxiang）

- SP孙尚香（sunshangxiang_sp） · `sp_sunshangxiang_fanxiang`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若场上有已受伤且你发动过“良助”令其摸牌的角色，你加1点体力上限并回复1点体力，势力变更为“吴”，然后获得“枭姬”
  - 引用：实现 1 处（`src/engine/turn-start-phase.ts`×1）；AI 2 处（`src/engine/ai-taunt.ts`×1、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【核心团攻略】蜀孙尚香——良君如有愿 助尔三军前（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mod=viewthread&ordertype=1&tid=1441870)
- [2] [三国杀:一将成名·SP孙尚香技能解析（站点：三国杀一将成名官网）](https://sanguosha.youxi.com/211282862/211290420/211384628.html)
- [3] [三国杀SP孙尚香-技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/hero-detail-65.html)

### 良助补牌分配

- 一名角色出牌阶段内回复体力后，二选一：自己摸一张，或令其摸两张；队友残血回桃、需要续爆时走令其摸两张，自己缺防御牌时走自摸。（来源：[1]）

### 返乡觉醒条件

- 准备阶段，场上存在已受伤且你发动过良助令其摸牌的角色，即加1点体力上限并回1血，失去良助获得枭姬；想觉醒就多走令其摸两张的选项给队友挂觉醒标记。（来源：[1]）

### 良助

- 回复体力必须发生在出牌阶段内；判定阶段吃桃、酒（如闪电濒死）不触发良助；觉醒为锁定+限定，满足条件必须发动，一局一次。（来源：[1]）
- 队友因火攻、属性杀传导、借刀、决斗失败等濒死，在出牌阶段内吃桃或酒均可触发良助；分配摸牌时先判断队友手牌余量，缺牌让其摸两张，自己回合外压力大则自摸补防御。（来源：[2]）
- 关键牌为桃与装备牌；良助跟队友回血绑定，优先跟能回血的队友组队；觉醒后枭姬靠失去装备区牌摸两张，回合内外均可触发，装备不要一次性丢光。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP孙尚香）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 良助**（SP孙尚香）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **回复 · 良助**（SP孙尚香）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 返乡**（SP孙尚香）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **回复 · 返乡**（SP孙尚香）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunshangxiang_sp
```
