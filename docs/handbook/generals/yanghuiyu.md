---
schema: 3
id: yanghuiyu
name: 羊徽瑜
status: auto-draft
sourceHash: 7edf77c96860b8fb63e082932faddb25ebeb7f0d308d6e19b1759eb00409ce32
guideCovers: ["发动时机·弘仪","补牌分配·弘仪","使用时机·劝封"]
---

# 羊徽瑜（yanghuiyu）

## 形态详情

- 技能组：羊徽瑜（yanghuiyu）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：8
- 需作者确认：无必须确认项（基础口径已内化；复盘发现未覆盖的进阶操作可直接写入本卡「攻略整理」小节，并在 frontmatter 的 `guideCovers` 登记覆盖项）
- 攻略内化：5 条操作逻辑
- 本文件源哈希：`7edf77c96860`

- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：无
- 技能：弘仪（`yanghuiyu_hongyi`）、劝封（`yanghuiyu_quanfeng`）
- 审校状态：auto-draft

## 技能组与差异

### 弘仪（yanghuiyu_hongyi）

- 羊徽瑜（yanghuiyu） · `yanghuiyu_hongyi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以选择一名其他角色，然后直到你的下个回合开始，当该角色造成伤害时，其进行一次判定，若结果为：红色，受伤角色摸一张牌；黑色，此伤害-1。
  - 引用：实现 8 处（`src/engine/game-actions/yanghuiyu-hongyi-skills.ts`×6、`src/engine/game-actions/yanghuiyu-skills.ts`×2）；AI 6 处（`src/engine/local-ai-play-tail.ts`×5、`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-skills-4b.ts`×6、`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-spec-optional-3.ts`×2 等 4 个文件）；登记：是
- 文本一致性：一致

### 劝封（yanghuiyu_quanfeng）

- 羊徽瑜（yanghuiyu） · `yanghuiyu_quanfeng`（限定技（limited）；濒死时（on_dying））
  - 权威描述：限定技，①当一名其他角色死亡后，你可以失去技能“弘仪”，然后获得其武将牌上的技能。若如此做，你加1点体力上限并回复1点体力；②当你处于濒死状态时，你可以加2点体力上限并回复4点体力。
  - 引用：实现 10 处（`src/engine/game-actions/yanghuiyu-hongyi-skills.ts`×5、`src/engine/game-actions/dying.ts`×4、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-4b.ts`×3、`checks/engine/_checks-spec-optional-3.ts`×1）；登记：否
- 文本一致性：一致

## 攻略整理（多来源整合）

> 已按技能/其他要点归并多篇攻略、合并跨来源重复内容；与技能文本冲突时以 `generals.ts` 为准。

**攻略来源**

- [1] [三国杀:重置版羊妹已正式登陆，原版VS重置你更喜欢哪一个?（站点：网易新闻客户端）](https://c.m.163.com/news/a/G8HQDQPL0546I6UX.html)
- [2] [界于禁被精品将碾压，羊徽瑜总算物有所值（站点：搜狐）](https://m.sohu.com/a/465681295_535159/)
- [3] [三国杀:羊徽瑜 武将词条（站点：萌娘百科）](https://mzh.moegirl.org.cn/%E4%B8%89%E5%9B%BD%E6%9D%80:%E7%BE%8A%E5%BE%BD%E7%91%9C)

### 弘仪

- 弘仪发动时机：出牌阶段限一次，指定一名其他角色，直到你的下个回合开始，其造成伤害时进行判定；红色则受伤角色摸一张牌，黑色则此伤害-1；先挂对敌方输出核心，再考虑挂队友输出位。（来源：[1]）
- 弘仪补牌分配：红色判定收益归受伤角色，黑色判定削减伤害；挂在队友菜刀身上时，己方输出碰到红判仍能帮受伤方补牌，挂在敌人身上则靠黑判压其伤害。（来源：[1]）
- 弘仪判定挂在被指定角色身上，其造成伤害时才判定；判定结果只影响本次伤害的补牌或减伤，选择目标前先看场上谁是主要伤害来源。（来源：[3]）

### 劝封

- 劝封使用时机：限定技，一名其他角色死亡后可失去弘仪，获得其武将牌上的技能（主公技除外），并加1点体力上限回1点；濒死状态时可加2点体力上限回4点。对方武将技能强再决定是否拿，弱技能不必为觉醒交出弘仪。（来源：[1]）
- 劝封遇强则强：阵亡武将技能强度高时失去弘仪换其全部技能，同时涨上限回血；自身濒死时还有一次加2上限回4血的保命机会，别在第一具尸体上就把限定技交掉。（来源：[2]）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（羊徽瑜）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **时机 · 弘仪**（羊徽瑜）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 弘仪**（羊徽瑜）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 弘仪**（羊徽瑜）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **留牌 · 弘仪**（羊徽瑜）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 劝封**（羊徽瑜）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 劝封**（羊徽瑜）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 劝封**（羊徽瑜）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **回复 · 劝封**（羊徽瑜）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yanghuiyu
```
