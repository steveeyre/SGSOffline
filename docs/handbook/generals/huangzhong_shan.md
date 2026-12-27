---
schema: 3
id: huangzhong_shan
name: 闪黄忠
status: auto-draft
sourceHash: 77977878c80b0635f4816c968f6b73dc2fd67c1600c5259d5dc9712e0e1c1768
---

# 闪黄忠（huangzhong_shan）

## 形态详情

- 技能组：闪黄忠（huangzhong_shan）
- 定位：直伤 / 技能直伤
- 合并形态数：1
- 审校优先级：16（变体（闪）；无检查引用：献馘）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`77977878c80b`
- 同族其他技能组（技能组不同，不合并）：[界黄忠（huangzhong_jie）](../generals/huangzhong_jie.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 闪黄忠（huangzhong_shan） | 4 / male / shu | `brawl` | 直伤 / 技能直伤 | 摧锋、登难、献馘 | auto-draft |

### 闪黄忠（huangzhong_shan）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：闪（未找到同名基武将，按独立卡处理）
- 副标签：收割残血
- 技能：摧锋（`huangzhong_shan_cuifeng`）、登难（`huangzhong_shan_dennan`）、献馘（`huangzhong_shan_xianguo`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/huangzhong_shan.json`。

## 技能组与差异

### 摧锋（huangzhong_shan_cuifeng）

- 闪黄忠（huangzhong_shan） · `huangzhong_shan_cuifeng`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可以视为使用一张唯一目标的伤害牌（无距离次数限制）。
  - 引用：实现 1 处（`src/engine/game-actions/huangzhong-shan-skills.ts`×1）；AI 7 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-preselect-options.ts`×2、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 登难（huangzhong_shan_dennan）

- 闪黄忠（huangzhong_shan） · `huangzhong_shan_dennan`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可以视为使用一张非伤害类普通锦囊牌。
  - 引用：实现 1 处（`src/engine/game-actions/huangzhong-shan-skills.ts`×1）；AI 7 处（`src/engine/local-ai-play-candidates.ts`×5、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-preselect-options.ts`×2、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

### 献馘（huangzhong_shan_xianguo）

- 闪黄忠（huangzhong_shan） · `huangzhong_shan_xianguo`（锁定技（locked）；回合结束时（on_turn_end））
  - 权威描述：锁定技，回合结束时，若你未造成伤害或造成的伤害值大于1，你重置“摧锋”；你发动“登难”指定过的目标若均受到过伤害，你重置“登难”。
  - 引用：实现 1 处（`src/engine/game-actions/huangzhong-shan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [定军之英黄忠技能词条对照（摧锋/登难/献馘）（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E9%BB%84%E5%BF%A0)
- [2] [【三国杀图鉴】黄忠篇：摧锋登难词条（站点：哔哩哔哩）](https://www.bilibili.com/read/mobile?id=35213268&opus_fallback=1)

### 摧锋使用时机

- 出牌阶段视为使用一张唯一目标伤害牌，无距离次数限制；需要补直伤、被卡距离或收残血时开，优先打高价值后排。（来源：[1]）

### 摧锋转化优先级

- 缺实体伤害牌时用它印【杀】、决斗、火攻等单目标伤害锦囊；手里已有实体杀时不必急交，限定技留着补刀或残局再用。（来源：[1]）

### 登难使用时机

- 出牌阶段视为使用一张非伤害类普通锦囊（无中生有、顺手牵羊、过河拆桥、铁索连环等）；目标尽量选后续能被集火到的角色。（来源：[1]）

### 登难转化优先级

- 登难指定过的目标若本回合均受到过伤害，回合结束自动重置；开登难后配合己方伤害把这些目标打出血，可循环再用。（来源：[1]）

### 献馘安全线

- 回合结束时若你本回合未造成伤害或造成的伤害值大于1，摧锋重置；想续用摧锋就要保证这回合打出哪怕1点伤害，不要为重置硬砍无关目标。（来源：[1]）

### 摧锋

- 两个限定技各自独立重置；开局先看敌我血线，按伤害牌和锦囊牌的缺口决定先交摧锋还是登难。（来源：[1]）
- 摧锋为限定技，只能指定单一目标的伤害类卡牌且无距离限制；登难为限定技，只能指定非伤害类普通锦囊牌，二者不要混用。（来源：[2]）

### 登难

- 登难重置条件是所选目标本回合内均受到过伤害；开登难前先看队友能否跟上伤害，选了打不到的目标等于白白交掉限定技。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪黄忠）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 摧锋**（闪黄忠）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 摧锋**（闪黄忠）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 摧锋**（闪黄忠）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **结算 · 摧锋**（闪黄忠）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 摧锋**（闪黄忠）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 登难**（闪黄忠）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 登难**（闪黄忠）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 登难**（闪黄忠）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **结算 · 登难**（闪黄忠）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **机制 · 献馘**（闪黄忠）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=huangzhong_shan
```
