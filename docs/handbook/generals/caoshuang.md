---
schema: 3
id: caoshuang
name: 曹爽
status: auto-draft
sourceHash: 82bbbadfeabf0bfb1fb25e9ec20bedbd2ddea30bddd5fde05d0b0798d32dacd8
---

# 曹爽（caoshuang）

## 形态详情

- 技能组：曹爽（caoshuang）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：10（长文本技能：擅专）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：6 条操作逻辑
- 本文件源哈希：`82bbbadfeabf`
- 同族其他技能组（技能组不同，不合并）：[谋曹爽（caoshuang_mou）](../generals/caoshuang_mou.md)

### 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 曹爽（caoshuang） | 4 / male / wei | `brawl` | 控制 / 减少手牌 | 托孤、擅专 | auto-draft |

### 曹爽（caoshuang）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：托孤（`caoshuang_tuogu`）、擅专（`caoshuang_shanzhuan`）

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/caoshuang.json`。

## 技能组与差异

### 托孤（caoshuang_tuogu）

- 曹爽（caoshuang） · `caoshuang_tuogu`（被动技（passive）；濒死时（on_dying））
  - 权威描述：当其他角色死亡时，你可以令其选择其武将牌上的一个技能（限定技、觉醒技、主公技除外），然后你依次执行以下所有项：1.失去上次以此法获得的技能；2.获得此技能。
  - 引用：实现 3 处（`src/engine/game-actions/caoshuang-skills.ts`×2、`src/engine/game-actions/dying.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-9.ts`×2、`checks/engine/_checks-skills-4b.ts`×1）；登记：否
- 文本一致性：一致

### 擅专（caoshuang_shanzhuan）

- 曹爽（caoshuang） · `caoshuang_shanzhuan`（被动技（passive）；on_damage_dealt）
  - 权威描述：①当你对其他角色造成伤害后，若其判定区没有牌，你可以将其一张牌置于其判定区，若此牌不是延时锦囊牌，则红色牌视为【乐不思蜀】，黑色牌视为【兵粮寸断】；②结束阶段，若你本回合未造成过伤害，你可以摸一张牌。
  - 引用：实现 6 处（`src/engine/game-actions/caoshuang-skills.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/wangyun-zu-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-core.ts`×3、`checks/engine/_checks-spec-optional-30.ts`×2、`checks/engine/_checks-skills-4b.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已将多篇攻略中相同的技巧合并整理，并保留来源编号；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [《三国杀》曹爽怎么样 技能效果分享（站点：九游）](https://a.9game.cn/news/4721129.html)
- [2] [跋扈二世祖曹爽攻略（托孤/擅专发动时机与条件）（站点：斗鱼鱼吧）](https://yuba.douyu.com/discussion/4773910/anchor)
- [3] [三国杀:曹爽 武将词条（站点：萌娘百科）](https://mzh.moegirl.tw/%E4%B8%89%E5%9B%BD%E6%9D%80:%E6%9B%B9%E7%88%BD)

### 托孤为限定技，整局一次

- 其他角色死亡时，可令其选择武将牌上的一个技能（限定技、觉醒技、主公技除外）由你获得；发动后会失去上一次以此法获得的技能，新技覆盖旧技。（来源：[1]）

### 其他要点

- 优先挑阵亡武将身上的强发动技、防御技或卖血技；辅助将的普通技能不如输出/生存技能值得交；也可以选择不发动，等更关键的武将阵亡再交。（来源：[1]）

### 擅专①

- 对其他角色造成伤害后，若其判定区无牌，可将其一张牌置入其判定区——非延时锦囊的红色牌视为【乐不思蜀】、黑色牌视为【兵粮寸断】；先打出伤害再贴延时控制，优先压敌方核心。（来源：[1]）

### 擅专②

- 结束阶段若本回合未造成过伤害，可摸一张牌补牌差；曹爽自身无防御，回合外留【闪】，不要为了贴兵乐把手牌打空。（来源：[1]）

### 托孤

- 托孤触发时机为一名其他角色死亡时，早于“角色死亡后”类技能；回合内、外任何阶段都可能触发，可自主选择是否发动，阵亡角色身上只有被禁类型技能时才无技可拿。（来源：[2]）

### 擅专

- 擅专只能在目标判定区没有牌时置入；被贴过乐/兵的目标不能再叠第二张延时锦囊，黑色牌转兵粮、红色牌转乐不思蜀，按敌方缺闪或缺粮的情况选择。（来源：[3]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（曹爽）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 托孤**（曹爽）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 托孤**（曹爽）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 托孤**（曹爽）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **模式 · 托孤**（曹爽）：主公技只在有主公位的模式（身份局 / 4v4 主公位）生效；无主公位模式按无此技能处理。
- **时机 · 擅专**（曹爽）：触发时机 on_damage_dealt：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 擅专**（曹爽）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **结算 · 擅专**（曹爽）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 擅专**（曹爽）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=caoshuang
```
