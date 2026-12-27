---
schema: 3
id: xiahoudun_mou
name: 谋夏侯惇
status: auto-draft
sourceHash: ef1875f8a532b83e5542b0a3e75e0db4dc313ba4d5e98fd96056b342c6b1d7da
---

# 谋夏侯惇（xiahoudun_mou）

## 形态详情

- 技能组：谋夏侯惇（xiahoudun_mou）
- 定位：防御 / 肉盾
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`ef1875f8a532`
- 同族其他技能组（技能组不同，不合并）：[夏侯惇 / 夏侯惇-竞（xiahoudun）](../generals/xiahoudun&xiahoudun_jing.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋夏侯惇（xiahoudun_mou） | 4 / male / wei | `brawl` | 防御 / 肉盾 | 刚烈、清俭 | auto-draft |

### 谋夏侯惇（xiahoudun_mou）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：谋（基武将：夏侯惇（xiahoudun））
- 技能：刚烈（`xiahoudun_mou_ganglie`）、清俭（`xiahoudun_mou_qingjian`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xiahoudun_mou.json`。

## 技能组与差异

### 刚烈（xiahoudun_mou_ganglie）

- 谋夏侯惇（xiahoudun_mou） · `xiahoudun_mou_ganglie`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你受到伤害后，你可以执行一项：1.弃置你或伤害来源的一张牌，若此牌为黑色，你执行选项2；2.对伤害来源造成1点伤害，若你与其手牌数相同，你执行选项1。
  - 引用：实现 8 处（`src/engine/game-actions/responses/direct-damage.ts`×5、`src/engine/game-actions/xiahoudun-skills.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 3 处（`src/engine/ai-skill-option.ts`×2、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-4b.ts`×2、`checks/engine/_checks-spec-optional-15.ts`×2、`checks/repo/_media-check.ts`×1）；登记：否
- 文本一致性：一致

### 清俭（xiahoudun_mou_qingjian）

- 谋夏侯惇（xiahoudun_mou） · `xiahoudun_mou_qingjian`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：每轮每名角色限一次，当一名角色的仅一张牌被弃置后，你可以令其获得之，然后你摸一张牌。
  - 引用：实现 6 处（`src/engine/game-actions/damage-triggers.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/direct-damage.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-skills-4b.ts`×3、`checks/engine/_checks-spec-optional-15.ts`×2、`checks/engine/_skill-confirm-policy.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [谋·夏侯惇｜重制上线✨（站点：三国杀咸话社区）](https://xhgame.sanguosha.cn/club/detail.html?id=13163822)
- [2] [三国杀:反伤怪也有烧脑时刻?谋夏侯惇改版该咋玩!（站点：搜狐）](https://www.sohu.com/a/1104927995_120594769)
- [3] [谋夏侯惇技能解析及玩法分析（站点：三国杀咸话社区）](https://xhgame.sanguosha.cn/detail.html?id=13437446)

### 刚烈卖血安全线

- 受到伤害后才可发动；选项一弃置你或伤害来源一张牌，若为黑色再执行选项二；选项二对伤害来源造成1点伤害，若你与其手牌数相同再执行选项一。留意双方手牌数差值，差值为1时先拆黑牌拉平手牌数，才能循环反伤。（来源：[1]）

### 刚烈代价取舍

- 先选拆牌还是直接反伤取决于手牌与牌色；拆自己的牌要权衡防御余量，拆对方优先拆黑牌以衔接反伤，别在手牌数悬殊时硬凑循环。（来源：[1]）

### 清俭代价取舍

- 每轮每名角色限一次，一名角色的仅一张牌被弃置后可令其获得之，然后你摸一张牌；刻意把弃牌数控制为1才能反复触发清俭过牌，别在一轮内多弃牌打断触发条件。（来源：[1]）

### 清俭补牌分配

- 回收的弃牌回到原角色手中，自己额外摸一张；把回收机会留给缺牌的队友或需要留牌反打的自己，黑色装备与关键牌优先留住。（来源：[1]）

### 改版后刚烈可循环触发

- 想肘击循环就要时刻关注自己和对方手牌数差值，尽量在差值为1时选选项一，拆出黑牌使双方手牌数相等，肘击对方后即可再次拆牌。（来源：[2]）

### 刚烈

- 刚烈结算时机偏晚，先求桃、结算当前回合角色卖血技能后再比手牌数量；核心牌为桃、黑色装备（尤其白银狮子）和黑色手牌，刷桃、无懈保队友为主，借清俭建立黑色装备和血量优势。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋夏侯惇）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 刚烈**（谋夏侯惇）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **代价 · 刚烈**（谋夏侯惇）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 刚烈**（谋夏侯惇）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 清俭**（谋夏侯惇）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 清俭**（谋夏侯惇）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 清俭**（谋夏侯惇）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xiahoudun_mou
```
