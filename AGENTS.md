# SGSOffline 协作入口

## 自对弈触发词（优先按此执行）

命中下列任一句（语义相同即可）就直接执行对应入口，不要重新设计流程。

| 用户说 | 入口 | 命令（在 `client/` 下执行） |
|--------|------|------------------------------|
| **“跑轻量自对弈，重点发现 bug”**（含“…尤其是引起对局崩溃或卡死的 bug”） | 轻量自对弈 | `npm run selfplay:bug -- --from=2000 --count=200` |
| **“跑自对弈，重点复盘分析发现错手，提升规则电脑水平”** | 自对弈复盘 | `npm run selfplay:review -- --from=3000 --count=4` |

- 两条入口都由 `client/scripts/batch-selfplay.mjs` 驱动：`selfplay:bug` = `--profile=bug`（关闭搜索、重吞吐），
  `selfplay:review` = `--profile=strength`（完整搜索、重质量）。
- 默认武将池统一为 **brawl（乱斗池）**；`--pool` 省略时不再跑 2013 池。
- 涉及“改动是否更强”的结论一律做成对 A/B：`check:swing` 默认乱斗池、3 个种子（6 局），每种子把补丁分别套在暖/冷方两局，对调座位抵消先手偏差。
- 仓库根目录有同名转发脚本，在根目录直接 `npm run selfplay:bug` / `npm run selfplay:review` 也可以，产物同样落在 `client/.batch/`。
- 命中后按下方对应小节执行，只读 `summary.txt` 与单个复现文件。

以下命令均在 `client/` 下执行；如果当前在仓库根目录，先 `cd client`。

---

## 轻量自对弈（找 bug：搜索关闭，重吞吐）

```bash
npm run selfplay:bug -- --from=2000 --count=200
```

- 默认关闭 PIMC/推演，单局超时 30 秒；每局独立子进程，崩溃或卡死不会中断整批。
- 200 局约 2–3 分钟；执行工具时把超时设为 ≥300000ms，避免被默认 2 分钟截断。
- 每轮用新种子段（如 2000–2199，下一轮 2200–2399）；不要反复只跑旧种子。
- 完成后**只读**：
  - `.batch/bug-*/summary.txt`
  - `failing.jsonl` 的前 20 条（按错误签名去重）
- 复现一个失败：

```bash
npm run repro -- --seed=2007 --pool=brawl --fast --dump=.batch/repro-2007.json
```

- 只读 dump 里的 `final.logTail`、`recent`、`rejected`、`error`、`final.pending`；不要读完整 `games.jsonl` 或整局日志。
- 复现卡死时退出码 1 是预期，dump 仍会写出；如果是崩溃且没有 dump，读 `failing.jsonl` 对应 seed 的 `stderrTail`。
- 每轮只修一个根因；修复后重跑同一批种子，并至少运行：

```bash
npm run check:selfplay:fast
```

- 引擎改动再补 `npm run check:regression` 和 `npm run check`。
- 判定：0 卡死、0 异常、0 超时、0 崩溃、0 协议错误，拒绝动作不超过 `--allow-rejected`（默认 0）。

---

## 自对弈复盘（找错手：完整搜索，重质量）

```bash
npm run selfplay:review -- --from=3000 --count=4 --trace
```

- 默认开启完整搜索，单局可能数十秒到数分钟，默认超时 900 秒；**不要用它跑数百局**。4 局通常需要数分钟；需要更多样本时再显式加 `--count=8`。
- 执行工具时把超时设为 ≥600000ms；超过 10 分钟请后台运行，不要用默认 2 分钟超时。
- 完成后**只读** `summary.txt` 中的：
  - `失误：...` 分类计数
  - `失误样本`（每条带 seed/step）
  - `搜索：...` 评估次数与耗时
  - `traces/seed-<seed>.jsonl`：逐动作轨迹，每条决策含候选与分数、`objective.reason`、选中键，
    以及动作前的手牌/装备/体力；复盘以它为准，不只看失误计数
- 单步复盘：

```bash
npm run repro -- --seed=3002 --pool=brawl --focus-step=88 --dump=.batch/repro-3002.json
```

- 一次只提出一个假设、只做一个补丁；先用少量种子做成对初筛：

```bash
npm run check:swing -- --patch=patch.json --games 3 --out=.batch/swing
```

- 3 个种子只做方向初筛（约 5–10 分钟），不作为最终结论；方向不对就丢弃补丁。
- 方向正确再后台扩大样本；只有“胜率提升且 `npm run check:regression` 不漂移”才保留补丁。

---

## 修复纪律（每轮都适用）

来源是 `docs/retro/2026-11-17-retro.md` 的返工统计：同类问题在两周内以不同武将、
不同文件重复出现，成本都花在重新定位上。

- **一个根因一条断言。** 修完要让 `checks/` 里某个检查在「修复前会失败」。
  只改实现、不留会失败的断言，等于这次修复下次要再做一遍。
  确实无法断言时，把复现条件写进 `docs/audit/confirmed-findings.md` 对应条目，并在回报里说明。
- **先判归属再动手。** 动手前先回答属于哪一类：字符串契约、AI 与引擎合法性不一致、
  变体继承、响应链重复入队。四类各有对应检查与修法，混在一起改会引入第二种不一致。
- **同一技能一次查完。** 改某个技能的判定时，搜出它的全部使用点一起确认，
  否则会出现 F-001 修完、F-005 才暴露的情况。
- 修复记录写进 `docs/audit/confirmed-findings.md`，编号唯一递增（`checks/repo/_findings-check.ts` 校验），条目含：文本依据、
  修复前现象、只读探针输出、改动位置、验证命令。
- 技能实现改动先等作者确认；`generals.ts` 的技能文本是权威。

## 字符串契约与变体 id

`skillId`、`pending.context` 键、技能子阶段后缀都是裸字符串，`tsc` 不会报错，
症状只会是「永远不触发」。改这些地方时按对应检查来：

| 契约 | 检查 |
|------|------|
| 源码里写出的技能 id 是否存在 | `checks/engine/_skill-id-check.ts` |
| 技能 id 的形状、归属、归一是否自洽 | `checks/engine/_variant-check.ts` |
| `context` 键的读写是否配对 | `checks/engine/_context-keys-check.ts` |
| `legal-actions` 与结算是否一致 | `checks/engine/_legal-check.ts` |
| `game-actions` 依赖方向 | `checks/engine/_import-guard-check.ts` |

变体技能（`<武将>_jie_<技能>` / `<武将>_jing_<技能>`）遵循：

- 变体形态只写在**中缀**。写成后缀 `..._jing` 不会被 `skillBaseId` 归一，
  会串到别的技能上（F-001 文聘镇卫就是这么错的）。
- 基武将有同名技能 ⇒ 复用基 id 共享实现；没有 ⇒ 登记进
  `_variant-check.ts` 的 `VARIANT_ONLY_SKILL_IDS`。
- 文本与基实现不同、机制也不同 ⇒ 用独立基 id 并登记 `SEPARATE_BASE_SKILL_IDS`（F-001 的做法）。
- 新增变体后必须回答「基武将的同名技能文本是否一致」，不一致就按上一条处理，
  不要靠归一蒙过去。

## 提交与工作区

- 结构改动（移动、拆分、改名、批量替换）与行为改动**分开提交**；混在一起就无法二分定位回归。
- 移动文件用一次提交完成并保持 `npm run check` 通过，不要边移边改逻辑。
- 临时脚本只放 `checks/`（共用 `harness.ts`）或 `.batch/`；`src/` 下不新增 `_` 前缀脚本。
  验证日志同样进 `.batch/`，不要落仓库根目录。
- 基础设施检查各写一片、各跑一个进程：`_checks-core`（原语与状态位）、`_checks-engine-rules`（引擎机制与模式规则）、
  `_checks-ai`（AI 决策）、`_checks-skills-1..5`（武将技能）。新增断言按主题放进已有分片：
  与具体武将无关的结算 / 日志 / 统计 / 询问流程 / 模式规则进 `_checks-engine-rules`，AI 决策进 `_checks-ai`，
  某武将的技能与它的 AI 行为进同一片技能分片。单文件超过约 3000 行就再开一片。
  拆分时原片保留前半段、新增 `<原片名>b.ts` 收后半段（在 `console.log('[段落]')` 边界处切），并在清单里紧跟原片登记；
  两片各自按实际使用裁剪 import、各自以 `finishChecks(...)` 收尾。
- 检查清单在 `client/checks-manifest.json`：新增/调整一片只改清单，不要再去拼 `package.json` 里的 check 长命令。
  单跑某几片用 `npm run check -- variant position`（按路径子串过滤）。
- 断言与夹具都在 `client/checks/harness.ts`：`check`/`finishChecks` 之外，`card()`、`buildMatch()`
  （3v3 空牌堆对局）、`buildBench()`（AI 基准固定阵容）、`findPending()`、`queue()` 也只此一份。
  检查文件按需导入（如 `import { buildMatch as build, card, check } from '../harness'`），不要在分片里再抄。
- 提交前 `npm run check` 必须通过；引擎改动再跑 `npm run check:regression`。

---

## 通用约束

- 小模型只做三件事：跑固定命令、读 summary/单个 repro、提出单点修复。
- 不读完整对局日志；不一次改多个文件；不自动提交。
- 技能实现改动先等确认；`generals.ts` 的技能文本是权威。
- 搜索预算用固定节点数，不用墙钟裁剪；`--fast` 只用于找 bug 和性能基线。
- 批量产物在 `.batch/`（已忽略）；保留 `summary.txt` 与需要的 `repro-<seed>.json`，其余可清理。

---

## 完成时的回报格式

```text
批次：种子 2000–2199，搜索 off（selfplay:bug）
结果：完成 198 / 卡死 1 / 超时 1 / 拒绝 2
首个问题：seed=2011，stuck pending=...
复现：npm run repro -- --seed=2011 --fast --dump=...
根因：<一句话>
修复：<文件:行号>，只改一处
回归：同批种子通过；check:regression 通过
```