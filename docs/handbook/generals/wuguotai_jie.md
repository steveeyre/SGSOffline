---
schema: 3
id: wuguotai_jie
name: 界吴国太
status: auto-draft
sourceHash: e6e6fba235beb51a9c5ded92319294aa2ca1732ad8195a7c37cc014ddb78bb55
---

# 界吴国太（wuguotai_jie）

## 形态详情

- 技能组：界吴国太（wuguotai_jie）
- 定位：回复
- 合并形态数：1
- 审校优先级：9（变体（界））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：10 条操作逻辑
- 本文件源哈希：`e6e6fba235be`

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界吴国太（wuguotai_jie） | 3 / female / wu | `brawl` | 回复 | 甘露、补益 | auto-draft |

### 界吴国太（wuguotai_jie）

- 定位：回复
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：甘露（`wuguotai_jie_ganlu`）、补益（`wuguotai_jie_buyi`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/wuguotai_jie.json`。

## 技能组与差异

### 甘露（wuguotai_ganlu）

- 界吴国太（wuguotai_jie） · `wuguotai_jie_ganlu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令两名角色交换装备区里的牌，然后若他们装备区里的牌数之差大于X（X为你已损失的体力值），你弃置两张手牌。
  - 引用：实现 5 处（`src/engine/game-actions/skill-resolve.ts`×4、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play-tail.ts`×4、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-4.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：是
- 文本一致性：一致

### 补益（wuguotai_buyi）

- 界吴国太（wuguotai_jie） · `wuguotai_jie_buyi`（被动技（passive）；濒死时（on_dying））
  - 权威描述：当一名角色进入濒死状态时，你可以展示其一张手牌，然后若此牌不为基本牌，该角色弃置此牌并回复1点体力。若其因此弃置了最后的手牌，其摸一张牌。
  - 引用：实现 5 处（`src/engine/game-actions/wuguotai-skills.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/skill-asks-branches.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_checks-spec-optional-5.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [界吴国太甘露交换装备与补益急救（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?mobile=no&mod=viewthread&tid=1442216)
- [2] [吴国太补益濒死与甘露配合思路（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?mod=viewthread&ordertype=1&tid=1409058)
- [3] [界吴国太技能解析：甘露装备流转（站点：手机搜狐网）](https://www.sohu.com/a/393351124_120099907)

### 发动时机

- 出牌阶段给队友换防具、武器或坐骑，把敌方关键装备换到己方；先看双方装备牌数，牌数差控制在已损失体力值以内可免弃手牌。（来源：[1]）

### 甘露

- **代价取舍**：装备牌数差过大时要弃两张手牌，优先用装备均衡的双方换；自己手牌少、血线低时避免强行甘露亏牌。（来源：[1]）
- 甘露可把队友的废装备换到敌方、把敌方武器防具换到己方，配合拆迁和集火；交换后装备归属随牌走，注意别把关键防具换给对面残血核心。（来源：[2]）
- 甘露每回合一次，优先在装备都成型后交换；把己方溢出的坐骑、武器换掉，换取队友的防具或加一马。（来源：[3]）

### 补益

- 当一名角色进入濒死状态时，你可以展示其一张手牌；若此牌不为基本牌，该角色弃置此牌并回复 1 点体力。若其因此弃置了最后的手牌，其摸一张牌。（来源：[1]）
- **代价取舍**：补益只对非基本牌生效，展示到基本牌救不回来；濒死角色手牌多为非基本牌时再交，手里握着桃、酒的目标优先留基本牌自救。（来源：[1]）
- **补牌分配**：弃掉最后手牌的濒死角色会摸一张牌，等于回血补牌；优先救需要续爆的队友，别把补益浪费在已满装备的角色身上。（来源：[1]）
- 补益在濒死时点发动，看到队友手牌以杀、装备、锦囊为主时大概率能救；连续救回同一人时留意其弃最后手牌后的摸牌补位。（来源：[2]）

### 其他要点

- 弃牌代价按装备牌数差结算，残血时 X 变大、容错提高，满血时牌数差稍大就会亏两张手牌，换前先数双方装备。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界吴国太）：桃与回复优先保证自己/核心队友不进斩杀线，注意手牌上限与溢出。
- **时机 · 甘露**（界吴国太）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 甘露**（界吴国太）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 甘露**（界吴国太）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 补益**（界吴国太）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 补益**（界吴国太）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **回复 · 补益**（界吴国太）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wuguotai_jie
```
