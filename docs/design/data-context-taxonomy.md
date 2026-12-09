# 待响应上下文：语义分类与命名模板

`PendingContext` 里剩下的待还字段，只有少数是「某个武将的私产」。按出现位置量出来的分布是：
只出现在一个文件的约 138 个，跨文件 666 个 —— 也就是说多数字段是响应链上的公共语义，
用「谁用得最多」来定归属一定会错。所以先按**语义类别**分类，再谈归属和命名。

这篇给的是分类判据和命名模板；具体字段的初筛结果由命令生成，不写死在这里。

## 两级判据

1. **先判语义类别**：这个键描述的是「谁」（角色）、「哪张牌」（素材）、「几次/几张」（数量）、
   「进行到哪一步」（进度）、「可选什么」（候选）、「怎么续跑」（快照）、「结果如何」（标记）、
   「允不允许」（开关）。
2. **再判归属**：私有状态 → `<skillId>` 前缀；公共语义 → 响应阶段前缀
   （阶段名取 [arch-trigger-model.md](arch-trigger-model.md) 的锚点：判伤前、出杀、闪避、濒死、弃牌、回合结束）。

顺序不能反。先按归属切，会得到「这个字段 20 个技能都在用，算谁的」这种无解问题；
先按语义切，公共字段自然落到「素材」「数量」这些阶段无关的桶里，归属问题就变成「该不该带前缀」。

## 类别与命名模板

| 类别 | 判据（键名里的词根） | 命名模板 | 正例 |
|---|---|---|---|
| 锚点与角色 | `index` `owner` `source` `user` `attacker` `victim` `giver` `receiver` `target` `partner` `seat` | `<skillId>_<角色>Index` | `luotong_jinjian_attackerIndex` |
| 牌与素材 | `card` `suit` `value` `name` `nature` `label` `category` `kind` `trick` `virtual` `equip` `judge` | `<skillId>_<素材>Id` / `_suit` / `_value` | `chengui_yingtu_recipeId`（示例形态） |
| 数量 | `count` `amount` `remaining` `max` `min` `times` `cost` `cap` | `<skillId>_<语义>Count` / `_Amount` / `_Remaining` | `machao_mou_tieqi_mouyi_amount` |
| 候选与可选 | `candidate` `pool` `indices` `choices` `options` `queue` `slots` `allowed` | `<skillId>_candidateIds` / `_pool` / `_queue` | `xunshi_zu_qingjue_cardIds`（候选牌集合） |
| 进度与子阶段 | `stage` `phase` `step` `cursor` `current` `first` `next` `skip` `defer` `locked` | `<skillId>_<阶段>Phase` / `_Stage` / `_Step` | `zhangzhi_bixin_phase` |
| 续跑快照 | `resume` `useData` `opts` `snapshot` `ctx` | `<skillId>_resume<语义>` / `<skillId>_<语义>Opts` | `shefuUseData`（设伏续跑，服务三个设伏技能） |
| 结果标记 | `used` `lost` `negated` `declined` `gained` `drawn` `shown` `judged` `stolen` | `<skillId>_<语义>Used` / `_Lost` / `_Declined` | `fenweiNegated` |
| 开关与强制 | `allow` `mandatory` `optional` `unavoidable` `confirm` `prevent` `noDodge` `noRespond` | `<skillId>_<语义>Allowed` / `_Mandatory` | `liegongNoDodge` |
| 私有参数 | 除上以外的都落这里 —— 这类名字只对写它的人有意义 | 必须先读结算代码改成有语义的名字 | `benyuX` → `benyu_?` |

### 三个必须先读代码才能动的桶

- **私有参数**（初筛后只剩 8 个）：`description`、`faction`、`options`、`killDamage`、`prepSkill`、
  `liyu`、`mouyiGain`、`tianduYang` —— 要么是跨技能通用（前五个），要么是一个实现服务多个同名技能
  （`liyu` 服务吕布（谋）/（界），`mouyiGain` 服务全部谋弈，`tianduYang` 服务四个天妒），进白名单不前缀化。
  其余 40 个已经逐个读完结算改成有语义的名字（映射见
  [data-pending-context.md](data-pending-context.md) 的「已还清单」）。
- **一个实现服务多个技能**：`shefu*` 8 个字段服务吕伯奢 / 陈宫（SP）/ 程昱三个设伏，
  前缀取技能名（`shefu`）而不是武将 id。
- **跨阶段复用**：`attackCard`（20+ 个技能读写）、`allowEquip`、`anxuReceiverIndex`
  这类，前缀只能是响应阶段，不能是技能 id。

## 命令

```bash
npm run map:ctx:tax          # 打印各类别计数与样例
npm run map:ctx:tax -- --write   # 重写 checks/data/ctx-taxonomy.tsv（逐字段：类别/范围/出现文件）
```

分类是**关键词初筛**，用于把 800 个字段切成可处理的块，不替代逐条复核：
`allowEquip` 会因词根含 `equip` 落到「牌与素材」，实际是开关；
`beigeVictimIndex` 因词根含 `min` 落到「数量」，实际是角色。按类别批量改名之前，先修正它附近的错分。

## 推进顺序

1. 单字母占位名（14 个）：改成 `<武将>_<语义>`，成本最低、收益最直观。
2. 单文件私有字段（约 138 个）：按武将包整批前缀化，每批重写基线。
3. 私有参数（初筛几十个）：读结算后再定类别。
4. 跨文件公共语义（666 个）：最后做，且要先在本文补一张「阶段 → 字段」表，
   否则仍会退回「按谁用得最多判归属」。

## 相关文档

- [data-pending-context.md](data-pending-context.md) — 前缀命名规则、存量基线、三条断言
- [arch-trigger-model.md](arch-trigger-model.md) — 五种挂法与阶段锚点（公共字段的阶段前缀取这里）
- [arch-overview.md](arch-overview.md) — `game-actions/` 模块职责
- [../log/2026-12-08-onboarding-review.md](../log/2026-12-08-onboarding-review.md) — 评审里「908 个上下文字段」的来源
- [../log/2026-12-09-index-wiring.md](../log/2026-12-09-index-wiring.md) — P2-② 的分批实施记录
