---
schema: 3
id: yanyan
name: 严颜 / 界严颜
status: auto-draft
sourceHash: 25061112d3e5ba4851f390bbe9a3f61264f3c7bdb7df3ffe4e72d67a283087e3
---

# 严颜 / 界严颜（yanyan）

## 形态详情

- 技能组：严颜（yanyan）、界严颜（yanyan_jie）
- 定位：防御 / 肉盾
- 合并形态数：2
- 审校优先级：5（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`25061112d3e5`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 严颜（yanyan） | 4 / male / shu | 未入池 | 防御 / 肉盾 | 拒战 | auto-draft |
| 界严颜（yanyan_jie） | 4 / male / shu | `brawl` | 防御 / 肉盾 | 拒战 | auto-draft |

### 严颜（yanyan）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / shu
- 将池：未入池
- 变体关系：无
- 技能：拒战（`yanyan_juzhan`）

### 界严颜（yanyan_jie）

- 定位：防御 / 肉盾
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：界（基武将：严颜（yanyan））
- 技能：拒战（`yanyan_jie_juzhan`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/yanyan.json`。

## 技能组与差异

### 拒战（yanyan_juzhan）

- 界严颜（yanyan_jie） · `yanyan_jie_juzhan`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为其他角色使用【杀】的目标后，你可以与其各摸一张牌，然后其本回合不能再对你使用牌。当你使用【杀】指定目标后，你可以获得其一张牌，然后你本回合不能再对其使用牌。
  - 引用：实现 16 处（`src/engine/game-actions/card-play.ts`×10、`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/respond-skill-activate.ts`×2 等 5 个文件）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 13 处（`checks/engine/_checks-skills-2b.ts`×5、`checks/engine/_checks-spec-optional-16.ts`×2、`checks/engine/_checks-spec-optional-46.ts`×2 等 6 个文件）；登记：否
- 严颜（yanyan） · `yanyan_juzhan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：转换技，阳：当你成为其他角色使用【杀】的目标后，你可以与其各摸一张牌，然后其本回合不能再对你使用牌；阴：当你使用【杀】指定目标后，你可以获得其一张牌，然后你本回合不能再对其使用牌。
  - 引用：实现 8 处（`src/engine/game-actions/card-play.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/conversion-skill.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-skills-2b.ts`×3、`checks/engine/_checks-spec-optional-16.ts`×2、`checks/engine/_checks-engine-rules.ts`×1 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀严颜 技能介绍（站点：三国杀移动版官网）](https://www.sanguosha.cn/pc/hero-detail-249.html)
- [2] [三国杀严颜 技能介绍（站点：三国杀OL官网）](https://www.sanguosha.com/hero/400)
- [3] [2.103版本更新公告 新增身份武将严颜（站点：三国杀OL官网）](https://www.sanguosha.com/news/20180912_6909_3018)

### 标准版拒战为转换技

- 阳——成为其他角色使用【杀】的目标后，与其各摸一张牌，然后其本回合不能再对你使用牌；阴——使用【杀】指定目标后，获得其一张牌，然后你本回合不能再对其使用牌；发动后切换形态。（来源：[1]）

### 界严颜拒战两个条件常驻、不转换

- 成为杀目标后与其各摸一张牌，对方本回合不能再对你用牌；自己杀指定目标后获得对方一张牌，自己本回合不能再对其用牌。（来源：[1]）

### 其他要点

- 阳/防御形态用于挡住连续出杀或爆发敌人；阴/进攻形态用于拆脆弱敌人的手牌或装备，但用过阴后本回合不能再对该目标用牌。（来源：[1]）

### 补牌分配

- 拒战的各摸/拿牌在双方之间互换，注意留在自己手里的是防御牌还是要打出去的进攻牌，按局势选择当前处于合适的形态。（来源：[1]）

### 标准版转换技阳/阴

- 阳为被杀后双方各摸一牌且对方本回合不能再对你用牌；阴为出杀后拿对方一牌且自己本回合不能再对其用牌。（来源：[2]）

### 拒战

- 根据局势判断使用拒战的时机，以便在需要时处于合适的形态：要防集火时留阳，要拆对方手牌装备时切阴。（来源：[2]）

### 转换技概念

- 发动后技能切换至另一形态，再次发动后切回初始形态；严颜初始为拒战1（阳）状态。（来源：[3]）

### 拒战1

- 其他角色对你出杀后，你和对方各摸1张牌，该回合内他不能再对你出牌；拒战2：你对其他角色出杀后，获得对方1张牌，本回合内你不能再对他出牌。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（严颜、界严颜）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 拒战**（严颜）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 拒战**（界严颜）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yanyan
```
