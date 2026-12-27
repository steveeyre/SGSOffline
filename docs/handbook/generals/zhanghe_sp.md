---
schema: 3
id: zhanghe_sp
name: SP张郃
status: auto-draft
sourceHash: 72fd69d95816b10195cd84e2daebf3cc34c0cc2485054d8445927fb1b087f3eb
---

# SP张郃（zhanghe_sp）

## 形态详情

- 技能组：SP张郃（zhanghe_sp）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：5（变体（SP））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`72fd69d95816`
- 同族其他技能组（技能组不同，不合并）：[界张郃（zhanghe_jie）](../generals/zhanghe_jie.md)、[闪张郃（zhanghe_shan）](../generals/zhanghe_shan.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP张郃（zhanghe_sp） | 4 / male / wei | `brawl` | 牌差 / 多摸牌 | 周旋 | auto-draft |

### SP张郃（zhanghe_sp）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 副标签：牌差/少弃牌
- 技能：周旋（`zhanghe_sp_zhouxuan`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/zhanghe_sp.json`。

## 技能组与差异

### 周旋（zhanghe_sp_zhouxuan）

- SP张郃（zhanghe_sp） · `zhanghe_sp_zhouxuan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：①弃牌阶段开始时，你可以将至多五张手牌置于你的武将牌上直到你的下个出牌阶段结束，称为“旋”；②当你使用牌时，你摸X张牌（若你的手牌数为全场唯一最多，则X为1，否则X为“旋”的数量），移去一张“旋”。
  - 引用：实现 8 处（`src/engine/turn-discard-phase.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-2b.ts`×2、`checks/engine/_checks-spec-optional-24.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀SP张郃武将技能介绍：周旋（站点：三国杀OL官网）](https://www.sanguosha.com/hero/357)
- [2] [疾如旋踵——群张郃周旋收益测算（站点：哔哩哔哩）](https://www.bilibili.com/opus/630487893313323024)

### 周旋

- 弃牌阶段开始时，你可以将至多五张手牌置于你的武将牌上直到下个出牌阶段结束，称为“旋”；当你使用牌时，你摸X张牌（若你的手牌数为全场唯一最多，则X为1，否则X为“旋”的数量），然后移去一张“旋”。（来源：[1]）
- **补牌分配**：留牌阶段把相对差的牌当“旋”存起来，用牌时靠“旋”数量摸牌；手牌不是唯一最多时摸牌更多，手牌唯一最多时只摸1张，优先在非手牌大王局面囤“旋”。（来源：[1]）
- 周旋囤牌不进弃牌堆，下个出牌阶段结束时剩余“旋”置入弃牌堆；首个回合可为凑“旋”数量少出牌，后续回合再用“旋”换过牌爆发。（来源：[1]）
- **补牌分配**：摸到的牌优先留防御和关键锦囊；“旋”是储备资源，别把杀闪桃全存进去导致回合外空手。（来源：[1]）

### 周旋收益随“旋”数量递增

- 旋数越多，用牌时摸牌收益越高；首个回合很可能为了攒旋数量而选择少量甚至放弃出牌，先囤三到四张“旋”再启动过牌。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP张郃）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 周旋**（SP张郃）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhanghe_sp
```
