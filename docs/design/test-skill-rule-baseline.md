# 技能规则口径库与变更联动

目标：让「武将技能实现与 `generals.ts` 文本不一致」不靠多开对局发现，而是由常驻检查在改文本、改实现时直接拦住。
本文描述规则口径库的组成、各份基线的职责，以及改文本 / 改代码后的固定动作。

## 三层结构

| 层 | 载体 | 职责 |
|---|---|---|
| 权威文本 | `client/src/engine/generals.ts` | 技能名与 `description` 是唯一语义权威；实现、条款、断言都必须向它对齐 |
| 条款表 | `client/checks/data/skill-spec.tsv` | 把文本拆成 7 列条款（`skill_id` / `seq` / `kind` / `clause` / `expect` / `assert` / `state`），`clause` 必须是描述原文的逐字片段 |
| 断言层 | `client/checks/engine/**`、`client/checks/repo/**` | 每条 `asserted` 条款对应 checks 里真实存在且含技能名的 `check('...')` 标签；引擎统一机制走 `engine` 档 |

条款 `kind` 词表：`时机` / `次数` / `数值` / `目标` / `条件` / `选牌` / `选项` / `效果` / `转化` / `可选`。
条款 `state`：`asserted`（有专属断言）、`engine`（出牌阶段限次由引擎统一机制裁决）、`partial` / `pending`（未断言，棘轮只减不增）。

## 规则口径库文件清单

`client/checks/data/` 下的基线都是**棘轮**（只减不增或需显式接受变更），不要直接改数字凑过检查：

| 文件 | 守护检查 | 作用 |
|---|---|---|
| `skill-spec.tsv` | `checks/repo/_skill-spec-check.ts` | 条款形状、clause 逐字来源于描述、assert 标签真实存在且含技能名、未断言数量只减不增、限次技能反向扫描 |
| `skill-spec-unlisted.json` | `checks/repo/_skill-spec-check.ts` | 文本写了限次但尚未进条款表的待收敛队列 |
| `skill-text-baseline.json` | `checks/repo/_skill-text-lock-check.ts` | `generals.ts` 技能名 + 描述文本哈希锁；改文本未同步条款表则红 |
| `skill-assert-baseline.json` | `checks/repo/_skill-assert-coverage-check.ts` | 断言覆盖基线 |
| `skill-smoke-baseline.json` | `checks/repo/_skill-smoke-check.ts` | 每个技能至少一条 skill_id 字面量触发 + 含技能名断言，未覆盖名单只减不增 |
| `skill-otherwise-baseline.json` | `checks/repo/_skill-otherwise-check.ts` | 文本含「否则」分支的缺口 |
| `skill-decline-baseline.json` | `checks/engine/_decline-lib.ts` 相关检查 | `SKILL_ACTIVATE_CONFIRM` 点「不发动」后的状态快照 diff 判定 |
| `skill-optional-baseline.json` / `skill-polarity-baseline.json` | `checks/repo/_skill-optional-check.ts` / `_skill-polarity-check.ts` | 「可选 / 极性」维度缺口 |
| `skill-smoke-report.md` / `skill-coverage-report.md` | 生成命令 | 技能 × 维度覆盖率快照，供人工盘点，不参与判定 |

补充：运行时 invariant（牌区重复、体力越界、询问越界、锁定技缺 `mandatory` 等）由 `client/src/engine/invariant-monitor.ts` 守护，
仅 `SGS_INVARIANT_MONITOR=1` 时在自对弈每一步生效；违例可用 `client/scripts/invariant-to-check.mjs` 从 `failing.jsonl` 生成最小回放断言。

## 变更联动一：改 `generals.ts` 文本

改任何技能名或 `description` 后，按固定顺序走：

1. 运行 `npm run check -- skill-spec skill-text-lock`（或 `node scripts/run-engine-checks.mjs checks/repo/_skill-spec-check.ts` / `_skill-text-lock-check.ts`）。
2. `_skill-spec-check.ts` 会要求旧 `clause` 仍逐字存在于新描述；`_skill-text-lock-check.ts` 会报「技能描述/名称发生未同步变更」。
3. 在 `skill-spec.tsv` 同步对应条款（`clause` 取新描述原文、必要时补新行、更新 `expect` / `state` / `assert`），并补/改 checks 里的断言，让 `asserted` 行有真实含技能名的 `check()` 标签。
4. 条款与断言就绪后，只接受本次改动的技能更新文本锁：
   `node scripts/run-engine-checks.mjs checks/repo/_skill-text-lock-check.ts --accept=<skill_id1,skill_id2>`。
   `--write-baseline` 只在首次建立或批量重建基线时用，不要用它代替 `--accept`。
5. 跑 `npm run check`；相关断言按变更守卫结果补跑。

效果：只改 `generals.ts` 文本而不动 `skill-spec.tsv` / 断言时，`_skill-text-lock-check.ts` 在 `npm run check` 中直接变红；
新增技能未登记基线也会红，删除技能留下残留 id 也会红。

## 变更联动二：改技能实现代码

`client/scripts/skill-change-guard.mjs` 根据 `git diff` 找出改动行上下文里的技能 id，映射到对应 checks 文件并可选直接运行：

```bash
node scripts/skill-change-guard.mjs --files=src/engine/game-actions/xxx-skills.ts   # 只看需要跑哪些断言
npm run check:affected                                                              # 看改动 + 直接跑对应断言
```

- 映射优先取 `skill-spec.tsv` 中 `state=asserted` 行的 `assert` 标签，在 `checks/**` 中找包含该标签的文件；
  未进条款表的技能退回 `skill_id` 字面量搜索。
- 找不到任何对应断言的技能会以非零退出码列出，必须先补断言与条款行。
- 只改公共引擎机制、改动行里识别不到技能 id 时，脚本会提示手动跑对应机制 checks（如 `_checks-engine-rules` / `_checks-ai`）。

## 通用规则口径（作者确认，2026-12-23）

以下口径为作者确认的统一解释，冲突时以此为准（补充记录时只追加、不改写原有条目）：
核对依据：三国杀官方规则集 3.0（https://gltjk.com/sanguosha/rules/ ）与《三国杀官方规则集 V1.0（2018.3.16）》（本地 PDF，附带的玩家注解仅供参考，正文条款与作者口径优先）。

| 主题 | 口径 |
|---|---|
| 结算询问顺序 | 任何结算的询问顺序均以**当前回合角色**为起点按**逆时针**（座次逆时针）依次进行 |
| 每阶段限一次 | 按 `turnSerial:turnPhase:actionPhaseSerial` 分桶：准备、判定、摸牌、出牌、弃牌、结束六个阶段各自独立计一次；回合内额外进入的出牌阶段算新的一段 |
| 锁定技 / 被动光环 | 不算「发动」，不进 `noteSkillUsed` 计数（对账器只数主动 / 确认 / 补记的发动） |
| 伤害数值 | 增伤与减伤同时存在时先加后减、结果不小于 0；「防止伤害」优先于增伤 / 减伤 |
| 视为使用 | 视为使用**形同于使用**（触发「使用牌时」类技能、占使用次数）；唯一区别是没有实体牌——依赖实体牌的技能（如【奸雄】回收伤害牌）不能回收视为使用的牌 |
| 使用与打出 | 响应【杀】使用【闪】、响应锦囊使用【无懈可击】、八卦阵判红**属于使用**；只有响应【万箭齐发】【南蛮入侵】使用的【闪】/【杀】**属于打出** |
| 无懈可击 | **算使用**：计入「此阶段限使用 X 张牌」（如孙鲁育【魅步】给予的【止息】状态）的计数，同样触发「使用牌时」类技能 |
| 摸牌与获得 | **摸牌**只限从牌堆顶 / 牌堆底获得；**获得牌**包括从牌堆顶 / 底、场上（判定区、装备区、手牌区）、弃牌堆、**中央区**获得。中央区是介于「处理区」与「弃牌堆」之间的临时中转区域：一名角色的回合内，所有本应进入弃牌堆的牌（被弃置的牌、使用后结算完毕的牌等）先进入中央区，该回合完全结束后再统一移入弃牌堆 |
| 中央区与弃牌堆 | **中央区**只含本回合因使用、打出、弃置、判定而离场的牌，本回合完全结束时归入弃牌堆；**弃牌堆**包含整场游戏的弃牌（牌堆洗牌时会回收）。技能按文本口径二选一读取：弃牌堆（帼武、坐瞻、承望、佚典、决进、承帆、铸币、督佐、佐练、承业、振翼、妙略、安国、鹍浴、无前等）不得读到本回合中央区牌；中央区（纵玄、暮往、云影、豪义、分敌、应援、金烬、勤慎、暗织、固政、伪谠、博图、流转、告变、赈济、力激、落英、匡谏、偏宠、再砺、探乱、俭衣、动刚（中央区为空才看弃牌堆）、舰楼、远虑、奋威、铭戒、挟势、溃诛、捐生、慎断、巨象、刃掣、牙镰、再起、剩墨、领戍、激昂（界孙策）、奸雄（界曹操）、制衡（SP孙权）、进趋（界王基）等）不得读到往回合弃牌堆 |
| 区域实现 | 引擎不改 `state.discard` 的物理存放：`Card.centralTurn === state.turnSerial` 表示仍在中央区；查询用 `game-actions/base.ts` 的 `getCentralCards` / `getDiscardPileCards`；回合完全结束时由 `turn-advance.ts` 的 `advanceAfterTurn` 调 `flushCentralZone` 清除标记归入弃牌堆；从弃牌堆/中央区取走的牌需 `clearCentralMark` |
| 弃置不足额 | 「弃置 N 张牌」不足则弃全部；若弃置牌是技能代价，不能弃置足额则技能无法发动 |
| 数值静态对账边界 | 「至多 / 最多 / 至少 / 一半 / 半数 / 各摸 / 额外 / 改为 / X」等动态量不做机械对账（仅对文本写死的「摸 N 张牌」对账） |
| 濒死结算 | 濒死状态是**插入结算**：立即中断当前正在进行的其他结算，优先处理 |
| 死亡结算 | 濒死结算中最终未被救回的角色**宣告死亡**；死亡结算优先于其死亡后触发的其他技能或奖惩 |

与检测器 A 的对应关系：第 1 条是后续「同时机顺序审计」的基准（当前检测器 C 仅做 order 对调反测）；第 4、5、7 条影响 `noteSkillUsed` 与「使用牌时」触发的归类；第 9 条是摸牌数值对账只认「摸 N 张牌」的依据；第 10 条是弃置数未纳入静态对账的原因之一；第 12、13 条待补「濒死中断 / 死亡优先」断言。

## 相关文档

- 技能规则审计（检测器 A/B/C/D 判据、命令与修复流水线）：[test-skill-audit.md](test-skill-audit.md)
- 工程结构与检查命令：[arch-overview.md](arch-overview.md)
- 自对弈验证与回归节奏：[test-selfplay.md](test-selfplay.md)
- 决策 A/B：[test-decision-ab.md](test-decision-ab.md)
- 修复台账：[CHANGELOG.md](../../CHANGELOG.md)
- 文档索引：[docs/README.md](../README.md)