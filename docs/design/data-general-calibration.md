# 武将标签校准：欢乐成双均衡自对弈

用全 AI 对局给 `docs/general-tags/generals-tags.xlsx` 的十维能力向量取观测值，重点回答三件事：
**回合外牌差（R）、回合内牌差（A）、伤害输出（O）**，同时给出控制（C）、生存（S）、配合供给（G）。

与 `selfplay:bug` / `selfplay:review` 的区别：

| | selfplay:bug | selfplay:review | **selfplay:pair:calib** |
| --- | --- | --- | --- |
| 目的 | 找崩溃/卡死 | 找错手 | 校准武将标签 |
| 模式 | 统率三军 / 乱斗池 | 统率三军 / 乱斗池 | **欢乐成双（4 席）** |
| 选将 | 脚本抓将 | 脚本抓将 | **无选将，脚本直接给阵容** |
| 阵容 | 随机 | 随机 | **全池均衡轮转** |
| 搜索 | 关 | 开 | 默认关（`--search` 可开） |

## 为什么不是固定组合

每局 4 名武将不重复，但**整批**按“欠场次优先 + 随机抖动 + 重复搭档惩罚”排：

- 每名武将出场次数相同（`--cycles=4` 时局数 = 池内武将数，每人正好 4 次）；
- 每名武将在 1/2/3/4 号位的次数也相同（各 1 次）；
- 同一对武将只碰一次（`--dry-run` 会打印“组合类型 / 同一对最多几次”）。

所以不是“ABCD 打若干局再 EFGH”，而是每局都换人、整批频率又完全均匀。换 `--lineup-seed` 可以换一套同样均衡、但组合不同的排法。

## 运行

```bash
# 第一次先看阵容均衡性，不跑对局
npm run selfplay:pair:calib -- --dry-run

# 默认：每将 8 次，局数 = 2 × 池内武将数，搜索关闭（约 15~20 分钟）
npm run selfplay:pair:calib

# 小样本：每将 4 次，局数 = 池内武将数
npm run selfplay:pair:calib -- --cycles=4

# 快速冒烟
npm run selfplay:pair:calib -- --games=40 --fast

# 要更高质量（单局数十秒，慎用）
npm run selfplay:pair:calib -- --cycles=2 --search
```

常用参数：

| 参数 | 说明 |
| --- | --- |
| `--cycles=N` | 每名武将出场 N 次（默认 8，局数 = ceil(N × 池内武将数 / 4)） |
| `--games=N` | 直接指定局数（优先于 `--cycles`） |
| `--from=N` | 起始种子（默认 5000） |
| `--lineup-seed=N` | 排阵容的种子（默认同 `--from`）；换它 = 换一套均衡组合 |
| `--fast` / `--search` | 关闭 / 开启搜索（默认关闭） |
| `--timeout=S` | 单局超时（默认 60 秒） |
| `--max-steps=N` | 单局最大步数（默认 60000） |
| `--out=DIR` | 产物目录（默认 `.batch/pair-calib-<时间>`） |
| `--patch=FILE` | 把补丁集同时套在暖/冷两方（开关类实验） |
| `--tags=PATH` | 武将标签表（默认 `docs/general-tags/generals-tags.xlsx`） |
| `--reuse=DIR` | 复用已有批次的 `games.jsonl` 重新汇总，不再跑对局 |
| `--min-games=N` | “样本充足”阈值（默认 8，低于它不进差异清单） |
| `--allow-rejected=N` | 允许的拒绝动作总数（默认 0） |
| `--xlsx=PATH` | 额外另存一份 xlsx 参考表 |
| `--dry-run` | 只排阵容并打印均衡性 |

产物在 `client/.batch/pair-calib-<时间>/`：

- `summary.txt` / `summary.json`：概览、均衡性、池内分布、失败签名
- `calibration.xlsx`：**另存的三页参考表**（批次概览 / 武将明细 / 标签差异），不动原表
- `calibration.csv`：逐武将指标 + 现有/建议 R/A/O/C/S/G + 差值（UTF-8 BOM，Excel 可直接开）
- `tags-diff.md`：只列样本充足且 |差值| ≥ 2 的项
- `games.jsonl`：逐局逐武将明细（原始计数 + 折算值）
- `logs/seed-<seed>.json`：单局完整记录（含 30 条日志尾部）
- `lineups.jsonl`：每局阵容，复核均衡性用

单局复跑：

```bash
node scripts/run-engine-checks.mjs checks/modes/HappyPair/_pair-calib-game.ts \
  --seed=6000 --lineup=caoren,caoshuang_mou,jiaxu_sp,zhangliao_xing --fast --format=text
```

## 指标口径

对齐 `docs/design/data-position-score.md` 的归属规则，只统计**技能带来的净变化**：

- **A（回合内牌差）**：自己回合内，手牌 + 装备的净增
  = 技能摸牌 + 从弃牌堆/武将牌上收回 + 从敌方获得 − 被敌方拿走 − **弃牌阶段被迫弃牌**
  - 摸牌阶段保底 2 张不计（人人都有，不构成能力差）；
  - 无中生有/五谷丰登这类牌本身效果不计；
  - 出牌阶段把牌打进弃牌堆不算损失（那是“把牌换成效果”）；
  - 摸 N 弃 N（制衡类）在行动阶段支付的牌不做冲减，会略高估——看 `raw.spentIn/Out` 可识别。
- **R（回合外牌差）**：同上，但只算非自己回合（含队友回合）。
- **G（配合供给）**：交给队友的牌 + 令队友摸的牌，归因给发起者，不重复计入自己的 A/R。
- **C（控制干预）**：从敌方获得的牌 + 日志里“弃置【敌方】的牌”事件，按发动者归因。
- **O（伤害输出）**：对敌方造成的实际扣血（`damageToEnemy`），每自己回合折算。
- **S（生存）**：存活率 + 终局体力比例（取存活率做池内比较）。
- **承伤 / 回复**：受到的伤害、自己或队友回复的体力，只作参考，不直接对应维度。

所有“回合内/外”以**该武将自己的回合**为界：队友回合算回合外。

## 怎么用结果校准

1. 先看 `tags-diff.md`：`|diff| ≥ 2` 的项就是“自对弈表现与人工评分差距最大”的武将。
2. 再看 `calibration.csv` 的绝对列（`回合内净牌差/回合`、`伤害/回合`、`控制/场`…），判断是标签偏了，还是 AI 没打出该武将的上限：
   - 观测高、标签低 → 标签可能低估，或该武将在快搜索下“躺赢”；
   - 观测低、标签高 → 先看 `技能/回合` 是否异常低（AI 不会用），再考虑下调。
3. 单武将样本 < `--min-games` 时不进差异清单；要更稳就加 `--cycles=8`或换 `--lineup-seed` 再跑一轮。
4. 结果只写到 `calibration.xlsx` / `calibration.csv`，**不会修改** `generals-tags.xlsx`；确认后的分值由人工粘回原表。

建议分的算法：把观测值转成池内 z 分数，再映射到标签表**同维度**的均值/标准差，最后夹到该维度的取值区间。
它回答的是“这名武将在池里相对排位，和它现在的分数是否匹配”，不是绝对值重算；最终改表仍以人工判断为准。

## 已知偏差

- 制衡/苦肉一类“弃 X 摸 Y”在行动阶段支付牌不冲减，A/R 会偏高。
- 控制只统计“获得敌方牌 + 日志可识别的弃置敌方牌”，拆牌类技能可能少计。
- 搜索关闭时 AI 水平有限，弱将可能因为对手更弱而刷出好看的数据；重要结论用 `--search` 小样本复核。
- 阵亡过早的武将 `ownTurns` 少，按回合折算的指标噪声大；`--min-games` 与多轮重跑是主要缓解手段。
- **xlsx 读取（2026-12-05 修复）**：旧解析器遇到自闭合空单元格（`<c r="L3" s="3"/>`）会把下一格吞进来，
  使 66 名武将的 `现有 R` 读成空值（其余维度恰好未受影响）。两个读取器已统一到 `scripts/lib/xlsx-read.mjs`；
  修复前批次（`pair-calib-run1`–`run3`）里 `现有 R` 为空的行，其 R 维差值不可信，需要重跑或忽略该列。

## 定位表（roles）与流派表（archetype）的关系

四张武将表按职责分工，不要互相抄名单：

| 表 | 回答什么 | 唯一读入口 | 谁在消费 |
|---|---|---|---|
| `GENERAL_ARCHETYPE_LIST`（`general-archetypes.ts`） | 这名武将靠什么赢：主分类 + 子流派 + 副标签 | `archetypeOf` / `generalsWithTag` | 台账、选将、本文件的校准口径 |
| `GENERAL_ROLES`（`general-meta.ts`） | 主职责（可多值），**只写偏离流派的例外** | `rolesOf` / `hasRole` | `ai-draft` 抓将协同、`ai-respond-helpers` 能否输出、`ai-strategy` 核心加权 |
| `GENERAL_TAGS`（`general-tags.ts`） | 玩法标签（`landlord` 等），与强度无关 | `tagsOf` / `hasTags` | 模式选池、位置评分 |
| `POSITION_ROLE_BY_ID`（`position-roles.ts`） | 坐哪个位置（七值单值），**只写偏离主定位的覆盖** | `positionRoleOf` | 布阵、位置评分、审计报表 |

**派生链只有这一条**，别在别处再写一遍优先级：

```
rolesOf(id)        = GENERAL_ROLES[id] ?? ROLE_BY_ARCHETYPE[archetypeOf(id).category] ?? ['core']
positionRoleOf(id) = POSITION_ROLE_BY_ID[id] ?? LEGACY_ROLE_MAP[rolesOf(id)[0]] ?? 'card'
                     └ source: 'explicit' | 'derived' | 'fallback'
```

- `rolesOf` 的流派映射：辅助/回复 → `support`、防御 → `tank`、菜刀/直伤 → `damage`、控制 → `control`、牌差/特殊 → `core`。
- 之前兜底是直接 `['core']`，把「没登记」和「真的是核心」混成同一件事：`ai-strategy` 给 core 额外 +8 抓将权重、
  `ai-respond-helpers` 把 core 当 `canDamage`，于是辅助型武将会被当成核心去抢、去出杀。
- 兜底的副作用仍在：`rolesOf` 缺省必然返回 `['core']`，所以「有没有数据」不能用它判断，要用 `hasRoleSource`；
  布阵侧同理，用 `positionRoleOf(id).source === 'fallback'`。
- `source === 'fallback'` 是**缺数据**，不是判定。检查与报表守这一条（`_checks-core`「武将均有定位来源」、
  `general-tables.ts` 的缺口审计），而不是守「覆盖表里必须有这个键」。

**冗余清零的两步**（改完各自的守卫会打红，见下）：

1. 定位表：`GENERAL_ROLES` 里与流派派生完全一致的条目已全部删除（脚本复用
   `.batch/p2-roles-redundancy.mjs` 复核，现冗余 0）。表里只剩两类：真例外（多定位或偏离流派）与「连流派都没有」的显式条目。
2. 布阵表：`POSITION_ROLE_BY_ID` 里与 `LEGACY_ROLE_MAP[rolesOf[0]]` 一致的条目已全部删除
   （`.batch/p2-position-redundancy.mjs` 复核），现表只剩「位置职责比主定位细」的覆盖（如主定位 damage 却坐 `burst`）。

守卫：`_archetypes-check.ts`「定位表不写与流派派生一致的条目」。新增武将时**只补流派表**，定位与布阵缺省由派生给出；
要偏离派生才写显式条目，并在行尾注明「主定位 X（派生 Y）→ 此处按 Z」。

两个坑：

- `positionRoleOf` 的派生输入是 `rolesOf`（含流派），**不是** `GENERAL_ROLES`：历史上有四处各写一份优先级
  （`roleOfGeneral`、`hasPositionRoleSource`、`general-tables.ts` 的 `missingOf`、报表），定位表瘦身后那些副本会让
  大批武将悄悄掉进 `'card'` 兜底。现已收成一个函数，改口径只改它。
- 删条目属于行为改动，即便「值与派生一致」也要先跑 `.batch/p2-roles-verify.mjs` / `.batch/p2-position-verify.mjs`
  这类逐 id A/B（它们拿 `git show HEAD:` 的旧表对比），再看检查；口径见 `log/2026-12-10-context-shared.md`。

改 `rolesOf` 的口径属于 AI 行为改动，`check:swing` 的 `--patch` 只能改候选分/否决，切不了角色表，所以用固定种子对比：

```bash
npm run selfplay:bug -- --from=2400 --count=40 --out=.batch/roles-ab-new   # 新兜底
npm run selfplay:bug -- --from=2400 --count=40 --out=.batch/roles-ab-old   # 临时还原旧兜底
```

40 局两侧都是 0 卡死 / 0 拒绝，暖冷胜率 18:22 与 20:20 的差异落在 ±10pp 噪声内，**不足以下强度结论**；
要改结论必须跑成对大批量（≥200 局同种子段）或另做带开关的对比。守卫是 `_checks-core`
「武将不会因缺定位而被当成核心」，只查兜底路径，显式登记成 `['core']` 的（如界陆逊）按人工口径豁免。

---

## 相关文档

- 评分口径与标签覆盖：[data-position-score.md](data-position-score.md)
- 产物：`client/.batch/pair-calib-*/`（`calibration.csv` / `tags-diff.md`），人工确认后才改表
- 自对弈验证的其它入口：[test-selfplay.md](test-selfplay.md)
