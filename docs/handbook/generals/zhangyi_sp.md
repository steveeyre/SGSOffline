---
schema: 3
id: zhangyi_sp
name: SP张翼
status: auto-draft
sourceHash: 3e1c0a54663c40d7a081793822b470c086c353dafa127d270a991e3a454fb46d
---

# SP张翼（zhangyi_sp）

## 形态详情

- 技能组：SP张翼（zhangyi_sp）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：12（变体（SP）；无检查引用：殿军）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`3e1c0a54663c`
- 同族其他技能组（技能组不同，不合并）：[张翼（zhangyi）](../generals/zhangyi.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP张翼（zhangyi_sp） | 4 / male / shu | `brawl` | 辅助 / 特殊辅助 | 殿军、亢锐 | auto-draft |

### SP张翼（zhangyi_sp）

- 定位：辅助 / 特殊辅助
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：SP（基武将：张翼（zhangyi））
- 技能：殿军（`zhangyi_sp_dianjun`）、亢锐（`zhangyi_sp_kangrui`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhangyi_sp.json`。

## 技能组与差异

### 殿军（zhangyi_sp_dianjun）

- SP张翼（zhangyi_sp） · `zhangyi_sp_dianjun`（锁定技（locked）；回合结束时（on_turn_end））
  - 权威描述：锁定技，回合结束时，你受到1点伤害并执行一个额外的出牌阶段。
  - 引用：实现 2 处（`src/engine/hand-tendency.ts`×1、`src/engine/turn-advance.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 亢锐（zhangyi_sp_kangrui）

- SP张翼（zhangyi_sp） · `zhangyi_sp_kangrui`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当一名角色于其回合内首次受到伤害后，你可以摸一张牌并选择一项：1.其回复1点体力；2.其本回合下次造成的伤害+1。若如此做，当其于本回合造成伤害时，其本回合的手牌上限等于0。
  - 引用：实现 4 处（`src/engine/game-actions/zhangyi-sp-skills.ts`×2、`src/engine/game-actions/responses/support.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-3b.ts`×3、`checks/engine/_checks-core.ts`×1、`checks/engine/_checks-skill-text.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [【金兰拜帖】廖化当先我殿后~张翼（站点：TapTap）](https://www.taptap.cn/moment/640722950349129050)
- [2] [4399三国杀OL 虎贲系列武将:张翼攻略（站点：4399游戏吧）](https://my.4399.com/yxsgqxz/gonglue/51487/)
- [3] [排位将推荐之张翼（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?filter=author&mobile=no&mod=viewthread&orderby=dateline&tid=1756984)
- [4] [分享两个小知识·张翼亢锐手牌上限（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?filter=digest&mobile=no&mod=viewthread&orderby=replies&tid=1759144)

### 定位与运行逻辑

- 殿军是锁定技，回合结束时自受1点伤害并追加一个额外出牌阶段；亢锐在他人回合内首次受伤后摸一牌并选回血或加伤，随后该角色本回合造成伤害后手牌上限归零。整体是靠自伤换双阶段爆发、绑定时限队友输出的武将。（来源：[1]）

### 殿军卖血安全线

- 锁定技必须触发，回合结束稳定掉1血；看似4血实则3血，1血且没桃酒时可能被殿军自伤带走，残局血量必须留余量，额外出牌阶段只有出牌阶段，没有准备、判定、弃牌和结束阶段。（来源：[1]）

### 亢锐卖血安全线

- 不管选回血还是加伤，该角色本回合一旦造成伤害，手牌上限即改为0；加伤爆发后要接受其空城，配合一波爆发型队友时值得，持续发育型队友慎给加伤。（来源：[1]）

### 亢锐使用时机

- 一名角色于其回合内首次受到伤害后才能发动；只认回合内首次，重复受伤不再触发，选择回血保残血队友还是加伤压敌方，看这回合输出是否已经展开。（来源：[1]）

### 殿军

- 殿军追加的额外阶段只有出牌阶段，不能再摸牌或弃牌；想屯牌的无中类牌留到第二阶段用，酒等加伤牌可在第一阶段用掉，加伤效果在第二阶段仍生效。（来源：[2]）
- 第一回合有完整弃牌阶段，第二个额外出牌阶段没有弃牌阶段；殿军每回合强制掉血，血线紧张时不要硬打双阶段输出，先保命等桃酒补给。（来源：[3]）

### 亢锐

- 亢锐加成的角色打出伤害后手牌上限归零，典韦这类一波爆发将吃加伤后容易直接空城；出牌阶段回复与回合结束阶段回复不互通，挂亢锐目标前先核对其受伤是否在自己回合内。（来源：[4]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP张翼）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **机制 · 殿军**（SP张翼）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 亢锐**（SP张翼）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 亢锐**（SP张翼）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 亢锐**（SP张翼）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **回复 · 亢锐**（SP张翼）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangyi_sp
```
