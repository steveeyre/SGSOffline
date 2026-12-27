---
schema: 3
id: zhangbu
name: 张布
status: auto-draft
sourceHash: 281bbfeeec99b125dc63f8f19552fc1979ae850a9228a7b9bfc725fdc880eb7e
---

# 张布（zhangbu）

## 形态详情

- 技能组：张布（zhangbu）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：4 条操作逻辑
- 本文件源哈希：`281bbfeeec99`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张布（zhangbu） | 4 / male / wu | `brawl` | 控制 / 减少手牌 | 惩凶、妄专 | auto-draft |

### 张布（zhangbu）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：无
- 技能：惩凶（`zhangbu_chengxiong`）、妄专（`zhangbu_wangzhuan`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhangbu.json`。

## 技能组与差异

### 惩凶（zhangbu_chengxiong）

- 张布（zhangbu） · `zhangbu_chengxiong`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用锦囊牌仅指定其他角色为目标后，你可以选择一名牌数大于等于X的角色（X为你此阶段内使用的牌数），然后你可以弃置其一张牌，若此牌颜色与你使用的锦囊牌颜色相同，你对其造成1点伤害。
  - 引用：实现 6 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-card.ts`×3、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 妄专（zhangbu_wangzhuan）

- 张布（zhangbu） · `zhangbu_wangzhuan`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当一名角色受到没有对应实体牌造成的伤害后，若你为伤害来源或者受伤角色，你可以摸一张牌，然后当前回合角色本回合非锁定技失效。
  - 引用：实现 6 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-damage.ts`×3、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [四血后真的很强吗？手把手教你玩张布（站点：网易订阅）](https://www.163.com/dy/article/L6O77B6J0546I6UX.html)
- [2] [三国杀张布武将技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/hero-detail-612.html)
- [3] [0501手杀正式服新武将势于吉、杨弘、张布上线制图速递（站点：哔哩哔哩）](https://www.bilibili.com/read/cv41546131/?opus_fallback=1)

### 惩凶

- **代价取舍**：使用锦囊牌仅指定其他角色为目标后，选一名牌数大于等于X的角色（X为本阶段已使用牌数）弃其一张牌；弃牌颜色与锦囊颜色相同则造成1点伤害；无目标锦囊（无懈可击）、含自己目标的五谷桃园不能触发；每出一张牌X增大，先出锦囊再拆牌，注意牌序别让惩凶空掉。（来源：[1]）
- 惩凶以锦囊牌为触发载体，选目标时手牌数要满足本阶段出牌计数；拆到与锦囊同色的牌才肘人，优先拆对手颜色明确的手牌。（来源：[3]）

### 妄专

- **补牌分配**：当一名角色受到没有对应实体牌造成的伤害后，若你是伤害来源或受伤角色，可摸一张牌，然后当前回合角色本回合非锁定技失效；配合惩凶锦囊压制对面技能发动。（来源：[1]）
- 每回合尽可能多使用锦囊并选择弃置敌人手牌进行干扰，颜色相同即有机会造成伤害；妄专摸牌后封当前回合非锁定技，用来干扰敌人技能发动。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张布）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 惩凶**（张布）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 惩凶**（张布）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 妄专**（张布）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangbu
```
