---
schema: 3
id: chunyuqiong_mou
name: 谋淳于琼
status: auto-draft
sourceHash: d337fdf908b9e10d92d363cbfab0d04414ddb7146d96b388cc46f140deda5a1d
---

# 谋淳于琼（chunyuqiong_mou）

## 形态详情

- 技能组：谋淳于琼（chunyuqiong_mou）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：11（变体（谋）；长文本技能：顽抗）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`d337fdf908b9`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋淳于琼（chunyuqiong_mou） | 5 / male / qun | `brawl` | 防御 / 肉盾 | 领戍、顽抗 | auto-draft |

### 谋淳于琼（chunyuqiong_mou）

- 定位：防御 / 肉盾
- 体力/性别/势力：5 / male / qun
- 将池：`brawl`
- 变体关系：谋（未找到同名基武将，按独立卡处理）
- 技能：领戍（`chunyuqiong_mou_lingshu`）、顽抗（`chunyuqiong_mou_wankang`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/chunyuqiong_mou.json`。

## 技能组与差异

### 领戍（chunyuqiong_mou_lingshu）

- 谋淳于琼（chunyuqiong_mou） · `chunyuqiong_mou_lingshu`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：①若你当前回合没有造成或受到过伤害，你可以将一张非基本牌当基本牌使用或打出；②你每回合首次造成或受到伤害后，可随机获得一张本回合进入弃牌堆的牌。
  - 引用：实现 11 处（`src/engine/game-actions/chunyuqiong-mou-skills.ts`×3、`src/engine/ai-respond/peach-save.ts`×2、`src/engine/game-actions/skill-resolve.ts`×2 等 7 个文件）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_checks-spec-optional-11.ts`×2、`checks/engine/_checks-skills-4b.ts`×1）；登记：是
- 文本一致性：一致

### 顽抗（chunyuqiong_mou_wankang）

- 谋淳于琼（chunyuqiong_mou） · `chunyuqiong_mou_wankang`（被动技（passive）；濒死时（on_dying））
  - 权威描述：当你进入濒死状态时，你可以回复1点体力，然后获得一个“抗”并摸两张牌。若如此做，此回合结束时，你可对本回合对你造成伤害的角色使用任意张【杀】，每使用一张【杀】移去一个“抗”（若有一名伤害来源死亡则移去所有“抗”）。停止使用【杀】后若仍然有“抗”，则你阵亡。
  - 引用：实现 4 处（`src/engine/game-actions/chunyuqiong-mou-skills.ts`×3、`src/engine/game-actions/skill-asks-branches.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-21.ts`×2、`checks/engine/_checks-skills-4.ts`×1、`checks/engine/_skill-confirm-policy.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [谋淳于琼爆料：领戍/顽抗技能文本与定位（站点：小米游戏中心）](https://game.xiaomi.com/viewpoint/173427280_1772449628791_16)
- [2] [新品武将谋淳于琼上线公告（站点：三国杀一将成名官网）](https://x.sanguosha.com/news/20260302_9276_4614.html)

### 领戍①

- 当前回合你尚未造成或受到过伤害时，可把一张非基本牌当基本牌使用或打出；回合内先别冲动卖血，保住这次非基本牌当基本牌（杀/闪/桃）的应急机会。（来源：[1]）

### 领戍②

- 每回合首次造成或受到伤害后，随机获得一张本回合进入弃牌堆的牌；捡牌是随机的，优先看能不能补杀、闪、桃，不要预期拿到特定牌。（来源：[1]）

### 顽抗

- 进入濒死状态时可回1点体力，获得一个“抗”并摸两张牌；回合结束时可对本回合对你造成伤害的角色使用任意张【杀】，每用一张杀移去一个“抗”（伤害来源死亡则移去所有“抗”）。（来源：[1]）
- 顽抗摸的两张牌优先留杀和距离牌，用于结束阶段反打伤害来源；手里无杀时不要硬开顽抗，“抗”用不掉会在停止用杀后阵亡。（来源：[1]）

### 补牌分配

- 顽抗摸牌后自己留防御牌和反打杀，多余牌可顺给队友；反打阶段优先集火同一伤害来源，尽快打死以清空所有“抗”，避免阵亡。（来源：[1]）

### 领戍

- 5体力但顽抗是临死反击，不是常规回血手段；血量低时先靠领戍转化和队友桃续命，不要把顽抗当安全线。（来源：[1]）
- 领戍的非基本牌当基本牌转化只在本回合无伤害记录时可用；一旦回合内先出杀命中或先挨打，这次转化机会当回合即消失。（来源：[2]）
- 领戍受伤后捡的弃牌堆牌来自本回合进入弃牌堆的牌，节奏上配合自己回合内打出的锦囊/装备更容易捡到可用牌。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋淳于琼）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 领戍**（谋淳于琼）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 领戍**（谋淳于琼）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 顽抗**（谋淳于琼）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **回复 · 顽抗**（谋淳于琼）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chunyuqiong_mou
```
