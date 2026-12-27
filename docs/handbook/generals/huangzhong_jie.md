---
schema: 3
id: huangzhong_jie
name: 界黄忠
status: auto-draft
sourceHash: a6eaf09d346b46fa39fc048d10ff79e824fa49d516bedc0a15b51897e669f2c1
---

# 界黄忠（huangzhong_jie）

## 形态详情

- 技能组：界黄忠（huangzhong_jie）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：9（变体（界）；长文本技能：烈弓）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`a6eaf09d346b`
- 同族其他技能组（技能组不同，不合并）：[闪黄忠（huangzhong_shan）](../generals/huangzhong_shan.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界黄忠（huangzhong_jie） | 4 / male / shu | `brawl` | 菜刀 / 强中 | 烈弓 | auto-draft |

### 界黄忠（huangzhong_jie）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：烈弓（`huangzhong_liegong`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/huangzhong_jie.json`。

## 技能组与差异

### 烈弓（huangzhong_liegong）

- 界黄忠（huangzhong_jie） · `huangzhong_liegong`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：①你对你计算与其距离不大于【杀】的点数的其他角色使用此【杀】无距离限制；②当你使用【杀】指定一名角色为目标后，你可以执行符合条件的项：1.若你的手牌数不小于其，其不能使用【闪】响应此【杀】；2.若你的体力值不大于其，此【杀】对其造成的伤害+1。
  - 引用：实现 5 处（`src/engine/game-actions/card-play.ts`×3、`src/engine/game-actions/options.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-7.ts`×3、`checks/engine/_checks-engine-rules.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界黄忠玩法与烈弓心得（三国杀咸话）](https://xhgame.sanguosha.cn/club/detail.html?id=12909080)
- [2] [菜刀三绝攻略——界黄忠（三国杀官方社区）](https://club.sanguosha.com/forum.php?filter=heat&mod=viewthread&orderby=heats&tid=573251)

### 烈弓

- 使用杀可选择距离不大于此杀点数的目标；指定目标后，若你的手牌数≥目标，其不能闪；若你的体力值≤目标，此杀伤害+1。（来源：[1]）

### 牌序

- 先使用能增加手牌的无中/顺手再出杀，保证手牌数≥目标触发强命；过河拆桥若拆手牌可先拆，拆装备/五谷/上装备等会减少自己手牌或增加对方手牌的牌放到杀后，避免丢失烈弓条件。（来源：[1]）

### 目标选择

- 优先团队集火目标，不要为贪+1伤害去杀满血非集火目标；自己2~3血打高血敌人可同时强命+加伤；手牌多、血线低就是爆发窗口。（来源：[1]）

### 血量控制

- 可适当卖到2~3血保持加伤威慑，但不要卖到1血被秒；满血时加伤难触发，靠手牌多打强命。（来源：[1]）

### 摸牌白怕断杀

- 留杀/酒，配给牌/包养队友；无距离限制但+1马/防御马仍可能卡距离，优先处理关键距离。（来源：[1]）

### 其他要点

- 有酒时先酒杀可放大+1伤害，尽量打在能触发加伤的高血目标上。（来源：[2]）
- 残血黄忠威胁大但嘲讽也高，手牌里留防御牌，别为了卖血主动空防。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界黄忠）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 烈弓**（界黄忠）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **目标 · 烈弓**（界黄忠）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 烈弓**（界黄忠）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huangzhong_jie
```
