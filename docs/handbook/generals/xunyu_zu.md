---
schema: 3
id: xunyu_zu
name: 族荀彧
status: auto-draft
sourceHash: c996db0ba530fb491c7ddba29443009314860f97d2b247f491f75416d57507b5
guideCovers: ["代价取舍·定安","补牌分配·定安","给牌目标·抚宁","卖血安全线·抚宁","卖血安全线·蹈节"]
---

# 族荀彧（xunyu_zu）

## 形态详情

- 技能组：族荀彧（xunyu_zu）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：15（变体（族）；长文本技能：定安）
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：8 条操作逻辑
- 本文件源哈希：`c996db0ba530`
- 同族其他技能组（技能组不同，不合并）：[界荀彧（xunyu）](../generals/xunyu.md)、[SP荀彧（xunyu_sp）](../generals/xunyu_sp.md)

- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 技能：定安（`xunyu_zu_dingan`）、抚宁（`xunyu_zu_funing`）、蹈节（`xunyu_zu_daojie`）
- 审校状态：auto-draft

## 技能组与差异

### 定安（xunyu_zu_dingan）

- 族荀彧（xunyu_zu） · `xunyu_zu_dingan`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当一个牌名的牌每回合第二次被使用后，若本回合未有角色进入过濒死状态，你与一名非目标角色各摸一张牌（每回合每名角色限一次），然后你对手牌最多的其他角色造成1点伤害，或令其弃置手牌中最多的同名牌。
  - 引用：实现 6 处（`src/engine/game-actions/xunyu-zu-luxun-skills.ts`×5、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-xunyu-zu-luxun.ts`×7、`checks/engine/_checks-xun-zu-audit.ts`×2）；登记：否
- 文本一致性：一致

### 抚宁（xunyu_zu_funing）

- 族荀彧（xunyu_zu） · `xunyu_zu_funing`（被动技（passive）；on_hp_changed）
  - 权威描述：每轮你的体力值首次变化后，你可将至少X张牌交给一名角色（X为你已损失体力值）。若你交给的牌颜色均相同，你回复1点体力；若你交给的牌数量大于本回合受到过伤害的角色数，你将手牌数调整至体力上限。
  - 引用：实现 8 处（`src/engine/game-actions/xunyu-zu-luxun-skills.ts`×6、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 3 处（`src/engine/ai-damage.ts`×1、`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-xun-zu-audit.ts`×2、`checks/engine/_checks-xunyu-zu-luxun.ts`×2、`checks/engine/_checks-ai.ts`×1）；登记：否
- 文本一致性：一致

### 蹈节（xunyu_zu_daojie）

- 族荀彧（xunyu_zu） · `xunyu_zu_daojie`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你每回合第一次使用非伤害普通锦囊牌结算结束后，你选择一项：1.失去1点体力；2.失去一个锁定技。然后令一名同族角色获得此牌。
  - 引用：实现 1 处（`src/engine/game-actions/options.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-xunyu-zu-luxun.ts`×5、`checks/engine/_checks-locked-ai.ts`×2）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容，并省略与上方权威描述重复的复述 1 条；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [消除武将信息差之族荀彧：定安/抚宁（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?authorid=22628&mobile=no&mod=viewthread&tid=2313705)
- [2] [族荀彧攻略：世人皆识时务，文若独为愚者（站点：小米游戏中心）](https://game.xiaomi.com/viewpoint/1624366642_1773121446239_13)

### 定安

- **代价取舍**：伤害与弃牌二选一；敌人手牌关键且数量多时打1点伤害，同类牌囤积时逼其弃同名牌；本回合有人进过濒死则定安不触发。（来源：[1]）
- **补牌分配**：摸牌的非目标角色优先选缺牌队友；定安是锁定技，记录的牌名第二次被使用就结算，留意场上重复使用的锦囊。（来源：[1]）
- 三技能限制不同：定安看本回合有无濒死，抚宁看每轮体力首次变化，蹈节看每回合首次非伤害锦囊；按各自身份条件发动，不要混淆回合与轮次。（来源：[2]）

### 抚宁

- 每轮你的体力值首次变化后，可将至少X张牌交给一名角色（X为已损失体力值）；给牌颜色均相同则回1点体力，给牌数量大于本回合受伤角色数则手牌调整至体力上限。（来源：[1]）
- **给牌目标**：牌一般交给队友；少数情况下可把闪电、借刀等废牌塞给对手，方便定安砸其手牌。（来源：[1]）
- **卖血安全线**：抚宁每轮只在体力首次变化后发动一次，该用不用本轮不能再发；3血将，给牌数量要满足回血/节命门槛，残血时别为凑条件把防御牌交光。（来源：[1]）
- 抚宁同色回血、牌数大于受伤人数节命；满血无人受伤时给一张即可触发，有一人受伤就要给两张同色牌。（来源：[2]）

### 蹈节

- 蹈节卖血安全线：每回合首次使用非伤害锦囊后，失1点体力或失去一个锁定技，再令同族角色获得此牌；残血优先选失锁定技。（来源：[1]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族荀彧）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **机制 · 定安**（族荀彧）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 定安**（族荀彧）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 定安**（族荀彧）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 抚宁**（族荀彧）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 抚宁**（族荀彧）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **回复 · 抚宁**（族荀彧）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **机制 · 蹈节**（族荀彧）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 蹈节**（族荀彧）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 蹈节**（族荀彧）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xunyu_zu
```
