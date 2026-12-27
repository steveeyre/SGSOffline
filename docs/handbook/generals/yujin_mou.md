---
schema: 3
id: yujin_mou
name: 谋于禁
status: auto-draft
sourceHash: e09f994e43ebd5e1996720134db231ae7a94404e20d96cf0f3a62f1cbaa9ed38
---

# 谋于禁（yujin_mou）

## 形态详情

- 技能组：谋于禁（yujin_mou）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`e09f994e43eb`
- 同族其他技能组（技能组不同，不合并）：[SP于禁（yujin_sp）](../generals/yujin_sp.md)、[界于禁（yujin_jie）](../generals/yujin_jie.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋于禁（yujin_mou） | 4 / male / wei | `brawl` | 防御 / 团队保护 | 狭援、节钺 | auto-draft |

### 谋于禁（yujin_mou）

- 定位：防御 / 团队保护
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：谋（未找到同名基武将，按独立卡处理）
- 技能：狭援（`yujin_mou_xiayuan`）、节钺（`yujin_mou_jieyue`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/yujin_mou.json`。

## 技能组与差异

### 狭援（yujin_mou_xiayuan）

- 谋于禁（yujin_mou） · `yujin_mou_xiayuan`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：每轮限一次，当其他角色受到伤害后，若此次伤害令其失去了全部的“护甲”，你可以弃置两张手牌，令其重新获得失去的“护甲”。
  - 引用：实现 6 处（`src/engine/game-actions/yujin-mou-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/options.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-core.ts`×2、`checks/engine/_checks-spec-optional-15.ts`×2）；登记：否
- 文本一致性：一致

### 节钺（yujin_mou_jieyue）

- 谋于禁（yujin_mou） · `yujin_mou_jieyue`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以令一名其他角色获得1点“护甲”，然后其可以交给你一张牌。
  - 引用：实现 11 处（`src/engine/turn-finish.ts`×4、`src/engine/game-actions/options.ts`×2、`src/engine/activation-preselect.ts`×1 等 7 个文件）；AI 3 处（`src/engine/ai-respond-targets.ts`×2、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-core.ts`×3、`checks/engine/_checks-spec-optional-13.ts`×2、`checks/engine/_skill-confirm-policy.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [谋于禁攻略及使用方法（站点：4399手机游戏网）](http://a.4399.cn/gl/45238791_83975.html)
- [2] [武将攻略：谋于禁（站点：荣耀俱乐部）](https://club-api.c.hihonor.com/thread-29529162-1-1.html)
- [3] [排位谋于禁攻略：一回合让队友扛无伤两点（站点：4399手机游戏网）](https://a.4399.cn/gl/38506054_83975.html)

### 狭援

- **代价取舍**：每轮限一次，其他角色受到伤害后，若此次伤害令其失去全部护甲，可弃两张手牌令其重新获得失去的护甲；被打穿多点护甲的队友能一次性补回，克制爆发加伤将；弃两张手牌是硬代价，留意自己手牌余量。（来源：[1]）
- **卖血安全线**：狭援只能对其他角色使用；保镖位，护甲被打掉也可配合卖血队友联动，不要为救队友把自己手牌打空；张春华等造成失去体力的武将无视护甲，护甲对其无效。（来源：[1]）
- 护甲上限五层，类似额外血量但不增加手牌上限；受伤优先扣护甲，护甲不足才扣血；体力流失可穿透护甲，狭援救不回这类伤害。（来源：[3]）

### 节钺

- **给牌目标**：结束阶段令一名其他角色获得1点护甲，然后其可以交给你一张牌；优先给缺生存的核心队友套甲，配合步骘、邓艾等刷牌；对方可不给牌，护甲仍照给。（来源：[1]）
- 节钺给队友套甲并换取一张牌，配合给牌将与谋系列武将滚牌差；单挑或队友全灭后个人能力偏弱。（来源：[2]）

### 狭援限制较多

- 每轮限一次、只能对其他角色、需失去全部护甲；使该角色失去全部护甲的伤害大于1时，发动后可恢复失去的全部护甲，可限制对手加伤技能的发动节奏。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋于禁）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 狭援**（谋于禁）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 狭援**（谋于禁）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 狭援**（谋于禁）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 节钺**（谋于禁）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yujin_mou
```
