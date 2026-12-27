---
schema: 3
id: luxun_shan
name: 闪陆逊
status: auto-draft
sourceHash: 543372bb8de5fb320e76060c7543c9dc8134ad0d6f47df8f30a9051f0785471c
---

# 闪陆逊（luxun_shan）

## 形态详情

- 技能组：闪陆逊（luxun_shan）
- 定位：控制 / 限制出牌
- 合并形态数：1
- 审校优先级：14（变体（闪）；无检查引用：逐北）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`543372bb8de5`
- 同族其他技能组（技能组不同，不合并）：[界陆逊（luxun_jie）](../generals/luxun_jie.md)、[谋陆逊（luxun_mou）](../generals/luxun_mou.md)、[SP陆逊（luxun_sp）](../generals/luxun_sp.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 闪陆逊（luxun_shan） | 3 / male / wu | `brawl` | 控制 / 限制出牌 | 诱进、待劳、逐北 | auto-draft |

### 闪陆逊（luxun_shan）

- 定位：控制 / 限制出牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：闪（未找到同名基武将，按独立卡处理）
- 副标签：菜刀/加伤、额外摸牌
- 技能：诱进（`luxun_shan_yujin`）、待劳（`luxun_shan_dailao`）、逐北（`luxun_shan_zhubei`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/luxun_shan.json`。

## 技能组与差异

### 诱进（luxun_shan_yujin）

- 闪陆逊（luxun_shan） · `luxun_shan_yujin`（主动技（active）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以与一名其他角色拼点，双方本回合不能使用或打出点数小于各自拼点牌的手牌，赢的角色视为对没赢的角色使用一张【杀】。
  - 引用：实现 11 处（`src/engine/game-actions/luxun-shan-skills.ts`×8、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/pindian.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-luxun-shan.ts`×3、`checks/engine/_checks-spec-optional-32.ts`×2）；登记：否
- 文本一致性：一致

### 待劳（luxun_shan_dailao）

- 闪陆逊（luxun_shan） · `luxun_shan_dailao`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，若你没有可以使用的手牌，你可以展示所有手牌并摸两张牌，然后结束此回合。
  - 引用：实现 3 处（`src/engine/game-actions/luxun-shan-skills.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 3 处（`src/engine/local-ai-play.ts`×2、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-luxun-shan.ts`×3）；登记：是
- 文本一致性：一致

### 逐北（luxun_shan_zhubei）

- 闪陆逊（luxun_shan） · `luxun_shan_zhubei`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，你对本回合受到过伤害或失去过最后手牌的角色造成的伤害+1，且你对其使用牌无次数限制。
  - 引用：实现 3 处（`src/engine/game-actions/luxun-shan-skills.ts`×2、`src/engine/game-actions/base.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [江山如故·合 陆逊全技能整理：诱进/待劳/逐北（站点：哔哩哔哩）](https://www.bilibili.com/opus/885601816718344244)
- [2] [江山如故合包新武将制图速递（陆逊 待劳）（站点：哔哩哔哩）](https://www.bilibili.com/read/cv30194824/?opus_fallback=1)

### 诱进

- 出牌阶段开始时与一名其他角色拼点，双方本回合不能使用或打出点数小于各自拼点牌的手牌，赢的角色视为对没赢的角色使用一张【杀】。（来源：[1]）

### 诱进发动时机

- 出牌阶段开始即结算；拼点挑手牌少、点数大概率小的目标，赢面更高。（来源：[1]）

### 诱进转化优先级

- 拼点挑大点牌保赢，输了也会被对方视为出杀，无闪时别硬拼；被压住的小点数手牌留到下回合。（来源：[1]）

### 待劳

- 出牌阶段若没有可以使用的手牌，可展示所有手牌并摸两张牌，然后结束此回合；手牌断档时触发，摸到的两张牌优先留闪桃防御。（来源：[1]）
- 待劳只在出牌阶段无可用手牌时发动，发动后结束回合；手里还有能出的杀/锦囊时不要空转待劳。（来源：[2]）

### 待劳补牌分配

- 待劳后回合直接结束，摸到的牌只用于下回合，不要期待本回合再出牌；防御牌优先留，进攻牌视下家局势保留。（来源：[1]）

### 逐北锁定技

- 你对本回合受到过伤害或失去过最后手牌的角色造成的伤害+1，且对其使用牌无次数限制；卖血安全线：主动挑已受伤/空手牌的目标收割，别把自己暴露在强命敌人面前。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪陆逊）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 诱进**（闪陆逊）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 诱进**（闪陆逊）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 诱进**（闪陆逊）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 待劳**（闪陆逊）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **机制 · 逐北**（闪陆逊）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luxun_shan
```
