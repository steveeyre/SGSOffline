---
schema: 3
id: pangtong_sp
name: SP庞统
status: auto-draft
sourceHash: 1068f1921bfdbbb46633c3876c5eb68740f4da7e264acf1eea99533655dd74fe
---

# SP庞统（pangtong_sp）

## 形态详情

- 技能组：SP庞统（pangtong_sp）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：11（变体（SP））
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：13 条操作逻辑
- 本文件源哈希：`1068f1921bfd`
- 同族其他技能组（技能组不同，不合并）：[神庞统（pangtong_shen）](../generals/pangtong_shen.md)、[界庞统（pangtong_jie）](../generals/pangtong_jie.md)、[谋庞统（pangtong_mou）](../generals/pangtong_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP庞统（pangtong_sp） | 3 / male / shu | `brawl` | 牌差 / 多摸牌 | 过论、送丧 | auto-draft |

### SP庞统（pangtong_sp）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 副标签：牌差/偷牌
- 技能：过论（`pangtong_sp_guolun`）、送丧（`pangtong_sp_songsang`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/pangtong_sp.json`。

## 技能组与差异

### 过论（pangtong_sp_guolun）

- SP庞统（pangtong_sp） · `pangtong_sp_guolun`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以展示一名其他角色的一张手牌，然后你可以用你的一张牌交换此牌。若如此做，交换前点数小的一方摸一张牌。
  - 引用：实现 5 处（`src/engine/game-actions/card-play-tail.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/skill-use.ts`×1）；AI 7 处（`src/engine/local-ai-play-tail.ts`×5、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-1.ts`×4、`checks/engine/_checks-phase-limit-95.ts`×2）；登记：否
- 文本一致性：一致

### 送丧（pangtong_sp_songsang）

- SP庞统（pangtong_sp） · `pangtong_sp_songsang`（限定技（limited）；on_killed）
  - 权威描述：限定技，当其他角色死亡时，若你已受伤，则你可以回复1点体力，否则你可以加1点体力上限。若如此做，你获得技能“展骥”。
  - 引用：实现 7 处（`src/engine/game-actions/pangtong-sp-skills.ts`×3、`src/engine/game-actions/skill-asks.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-spec-optional-2.ts`×3、`checks/engine/_checks-otherwise.ts`×2、`checks/engine/_checks-skills-1.ts`×2 等 4 个文件）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [消除武将信息差：SP吴庞统（过论/送丧/展骥）（站点：三国杀官方社区）](https://club.sanguosha.com/thread-2357874-1-1.html)
- [2] [SP庞统解析：送丧虽至，过论换牌与展骥过牌（站点：今日头条）](http://m.toutiao.com/group/6866041070652916227/)
- [3] [武将介绍——SP庞统（站点：三国杀移动版官网攻略中心）](https://www.sanguosha.cn/pc/guide-info-25.html)
- [4] [【品贤料士】SP庞统简要攻略（站点：三国杀官方社区）](https://club.sanguosha.com/young/forum.php?from=album&mobile=no&mod=viewthread&tid=524470)

### 过论

- 出牌阶段限一次，展示一名其他角色的一张手牌，然后可用自己的一张牌交换此牌；交换前点数小的一方摸一张牌。（来源：[1]）
- 获得展骥后，出牌阶段内因摸牌且非因本技能得到牌时可再摸一张；与过论配合拉开牌差，回合内过牌动作尽量连贯。（来源：[1]）
- 过论是一回合一次的换牌技，受出牌阶段次数影响；被乐不思蜀、翻面后本回合无法发动，队友开额外出牌阶段时可再用一次。（来源：[2]）
- 过论换到的牌进入自己手牌后，配合展骥在出牌阶段连续过牌；关键防御牌优先留下，不要为了牌差把闪、桃换出去。（来源：[3]）
- 过论先展示对方手牌、全场可见，再选自己的牌（可以是装备牌）；比点数定摸牌方，交换与摸牌顺序不要弄反。（来源：[4]）

### 发动时机

- 出牌阶段空闲时点发动；先看对方被展示出的牌，再决定拿自己哪张牌去换，不要先甩手牌再看对方牌。（来源：[1]）

### 目标优先级

- 优先选手牌多、牌面不明的敌人；只有对方展示出桃、无懈可击、关键锦囊等高价值牌时才值得换，垃圾牌不值得动。（来源：[1]）

### 补牌分配

- 用大点牌换对方小点牌时自己占优；即便自己点数小输掉摸牌，换牌本身也完成了资源置换；摸到的牌优先留回合外防御牌。（来源：[1]）

### 送丧

- 限定技，当其他角色死亡时，若你已受伤，可回复1点体力；否则可加1点体力上限；若如此做，获得技能“展骥”。（来源：[1]）
- 送丧触发于其他角色死亡的时点，是被动限定技；平时不用主动找发动时机，有角色濒死时先想好回血还是加上限。（来源：[2]）

### 使用时机

- 送丧一局只能发动一次；已受伤选回血，未受伤选加体力上限，选择前先判断本局更缺血线还是体力上限。（来源：[1]）

### 其他要点

- 展骥类似自书，但只有从牌堆摸到的牌才触发额外摸牌；顺手牵羊、借刀杀人获得的牌不触发，规划回合内摸牌来源时注意区分。（来源：[3]）

### 交换前先判断牌值与点数

- 对方展示的牌价值高就主动换，自己手里的装备牌若非急需穿戴可作为交换素材。（来源：[4]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP庞统）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 过论**（SP庞统）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 过论**（SP庞统）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 过论**（SP庞统）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 送丧**（SP庞统）：触发时机 on_killed：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 送丧**（SP庞统）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 送丧**（SP庞统）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **回复 · 送丧**（SP庞统）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=pangtong_sp
```
