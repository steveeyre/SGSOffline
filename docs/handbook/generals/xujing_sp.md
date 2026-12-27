---
schema: 3
id: xujing_sp
name: SP许靖
status: auto-draft
sourceHash: aa97dd879cce6ecb4a83ccf02b8a7afc72d4a86fab5815b7f832901ed96aa926
---

# SP许靖（xujing_sp）

## 形态详情

- 技能组：SP许靖（xujing_sp）
- 定位：辅助 / 主动补牌
- 合并形态数：1
- 审校优先级：9（变体（SP）；长文本技能：赏誉）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`aa97dd879cce`
- 同族其他技能组（技能组不同，不合并）：[许靖（xujing）](../generals/xujing.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP许靖（xujing_sp） | 3 / male / shu | `brawl` | 辅助 / 主动补牌 | 赏誉、才瑕 | auto-draft |

### SP许靖（xujing_sp）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：SP（基武将：许靖（xujing））
- 技能：赏誉（`xujing_sp_shangyu`）、才瑕（`xujing_sp_caixia`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/xujing_sp.json`。

## 技能组与差异

### 赏誉（xujing_sp_shangyu）

- SP许靖（xujing_sp） · `xujing_sp_shangyu`（锁定技（locked）；on_game_start）
  - 权威描述：锁定技，游戏开始时，你获得一张【杀】并标记之，然后将之交给一名角色：1.当一名角色使用此【杀】造成伤害后，你与其各摸一张牌；2.当此【杀】进入弃牌堆后，你将之交给一名本回合未以此法获得过此【杀】的角色。
  - 引用：实现 3 处（`src/engine/game-actions/xujing-sp-skills.ts`×3）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-4b.ts`×1）；登记：否
- 文本一致性：一致

### 才瑕（xujing_sp_caixia）

- SP许靖（xujing_sp） · `xujing_sp_caixia`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：当你造成或受到伤害后，你可以摸至多X张牌（X为游戏人数且至多为5），此技能失效直到你之后累计使用等量张牌。
  - 引用：实现 3 处（`src/engine/game-actions/xujing-sp-skills.ts`×3）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-4b.ts`×3）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [军八梯度表评析：许靖（新）赏誉与才瑕（站点：哔哩哔哩）](https://www.bilibili.com/read/cv31884657/?opus_fallback=1)
- [2] [十周年活动新将许靖上线（站点：三国杀OL官网）](https://www.sanguosha.com/news/20230927_5620_0617)
- [3] [0929十周年制图速递：新将许靖（站点：哔哩哔哩）](https://www.bilibili.com/read/cv26797557/?opus_fallback=1)

### 赏誉

- **给牌目标**：游戏开始获得一张【杀】并标记，交给一名角色；该杀造成伤害后你与其各摸一张；杀进入弃牌堆后再流转给一名本回合未以此法获得过此杀的角色，让杀持续在场上流动找伤害。（来源：[1]）
- 赏誉的标记杀优先给能稳定出杀的队友或可收割的残血敌人；杀造成伤害的双摸是主要补牌来源，流转时避开本回合已拿过此杀的角色。（来源：[2]）

### 才瑕

- **卖血安全线**：造成或受到伤害后可摸至多X张牌（X为游戏人数，至多5）；3血无防，卖血拿牌要留闪桃兜底，不要为补牌主动吃伤害。（来源：[1]）
- **补牌分配**：摸牌后技能进入失效，直到累计使用等量张牌才恢复；先把摸到的牌尽快用出去，别囤牌导致技能长时间哑火。（来源：[1]）
- 才瑕摸牌数量随游戏人数变化，人多局收益高；摸牌后尽快打出等量牌恢复技能，避免后续回合断补牌。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP许靖）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **机制 · 赏誉**（SP许靖）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 才瑕**（SP许靖）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xujing_sp
```
