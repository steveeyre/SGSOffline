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

## 相关文档

- 工程结构与检查命令：[arch-overview.md](arch-overview.md)
- 自对弈验证与回归节奏：[test-selfplay.md](test-selfplay.md)
- 决策 A/B：[test-decision-ab.md](test-decision-ab.md)
- 修复台账：[CHANGELOG.md](../../CHANGELOG.md)
- 文档索引：[docs/README.md](../README.md)