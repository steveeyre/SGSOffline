# 选将附加规则：奇技与点将（斗地主 / 欢乐成双）

斗地主与欢乐成双的选将阶段有两条可选附加规则：**奇技模式**（每席额外选一个技能）与**点将**（从模式全池任选武将）。两者可以同时开启。

## 一、奇技模式

选将时每名角色额外获得 3 个奇技候选，与武将同时选定。奇技取自乱斗池武将技能，选定后直接写入该武将的 `acquiredSkills`，引擎按原有 `hasSkill` 路径识别。

### 入口

大厅选择「斗地主」或「欢乐成双」后，「玩法」一栏可切换：

- **标准**：原有选将（点一次高亮，再点一次确认）
- **奇技模式**：选将时每席额外出现 3 个奇技卡，武将与奇技都选好后点该列的「确认」按钮

两种模式共用同一套选将流程，差别只在是否有奇技候选与确认按钮。

### 规则

- 每名角色 3 个奇技候选，四（三）个席位各自独立抽取；候选之外还有「任选」入口，可以搜索并挑选目录里的任意奇技。
- **玩家先选、电脑后选**：建局只为人类席位抽候选，AI 席位等玩家全部确认后才现场抽取，并避开玩家已定的奇技；因此玩家任选时不会被 AI 抢走技能。
- 候选先排除该席位武将已有的技能，再排除其他席位已抽到的技能；任选时只要求技能在目录内、且不与已提交的奇技重复（同一方两个席位之间仍去重）。
- 奇技与武将必须同时确认：只选武将或只选奇技时「确认」按钮保持禁用。
- 单击武将卡或奇技卡即选中并触发闪动光效，不需要二次点击。
- 选定后奇技进入武将的 `acquiredSkills`，界面上按原技能名展示。

### 抽取范围

`client/src/engine/oddity.ts` 的 `oddityCatalog()` 铺平乱斗池全部武将技能，并排除：

| 排除项 | 原因 |
| --- | --- |
| 地主专技（飞扬 / 跋扈 / 强易） | 只属于地主 |
| 觉醒技 | 依赖觉醒条件与前置技能 |
| 主公技（描述以「主公技」开头） | 依赖势力与身份 |

排除后池外只剩 8 个觉醒技，其余乱斗技能全部在池内。

限定技与怀橘、袭爵、巨贾都在池内：限定技按 `usedLimitedSkills` 正常去重，发动后即标记已用；这三个开局类技能依赖落座后的开局钩子补标记，钩子改用 `hasSkillOnGeneral` 判定，奇技版本同样发出“橘”“爵”并结算巨贾的多摸。

主公技按「描述是否以主公技开头」判定，避免误伤：焚心的描述是“获得其武将牌上的所有技能（限定技、觉醒技、使命技、主公技和持恒技除外）”，只是提到主公技，本身仍可作奇技。

眩惑（法正）也可作奇技：它令他人出杀后，结算结束会往队列尾部补一个「把出牌阶段还给当前回合角色」的任务，因此不会出现回合停在摸牌阶段的问题。

规则 AI 用 `oddityScore()` 在候选里选：摸牌、造成伤害、回复、拿牌等高价值关键词加分，「每回合限一次」「翻面」「失去体力」等代价减分。评分只用于 AI 与脚本兜底，界面仍是玩家自选。

传入该席位武将的技能 id 时，还会叠加 `skillSynergyWeight()` 的技能级联动分（`client/src/engine/general-meta.ts`）：技能级联动只作用于同一名角色，所以只与“该角色已拥有的技能”配对——奇技模式是“武将 + 奇技”，双将或首领多技能是“两套技能集中在同一角色”，两者共用同一张表。例如诸葛恪【黩武】+ 界张春华【伤逝】、界贾诩【帷幕】+【强袭】。联动表只登记引擎里真实成立的组合，界/竞形态按基础技能 id 归一。

### 点将的配合

点将不改变奇技规则：开启奇技模式时仍需同时选定奇技，奇技同样可任选（见下节）。

### 实现位置

| 文件 | 职责 |
| --- | --- |
| `shared/src/index.ts` | `OddityOption`、选将态的 `oddities` / `oddityPicked`、`GameState.oddityMode` |
| `client/src/engine/oddity.ts` | 技能目录、抽取、AI 评分 |
| `client/src/modes/HappyPair/pair-match.ts` | 开局抽奇技、`pairConfirmPick`、落座时授予 |
| `client/src/modes/FightTheLandlord/landlord-match.ts` | 同上，`landlordConfirmPick` |
| `client/src/modes/*/…-draft.ts` | AI 席位选将时现场抽奇技并选一个，避开已定奇技 |
| `client/src/components/OddityPicker.tsx` | 「任选」弹窗（搜索技能名/武将名，已被选的置灰） |
| `client/src/pages/LobbyPage.tsx` | 「玩法」开关 |
| `client/src/modes/*/…PickPage.tsx` / `…PickPage.css` | 奇技卡、确认按钮、选中闪动光效 |

`pairPickGeneral` / `landlordPickGeneral` 保留原签名；奇技模式下若调用方没给奇技，会由 `pickOddity` 兜底，因此自对弈与固定种子回归无需改造。自对弈走 `autoDraft=true`（建局即全席抽候选），真人路径走 `autoDraft=false`（玩家先选）。

### 扩展

新增武将技能后不需要额外登记，`oddityCatalog()` 会自动收录。若某个技能不能作为奇技（例如依赖觉醒前置或其他武将专属状态），把技能 id 加入 `EXCLUDED_SKILL_IDS`，并在 `client/checks/modes/_checks-oddity.ts` 补一条断言固定该排除行为。

新增开局类技能时，落座钩子要用 `hasSkillOnGeneral` 而不是 `def.skills` 判断，否则被选作奇技时不会触发。

### 验证

```bash
npm run check                 # 含 checks/modes/_checks-oddity.ts
npm run check:selfplay-pair   # 标准模式
npm run check:selfplay-ddz
```

自对弈支持奇技模式：

```bash
node scripts/run-engine-checks.mjs checks/modes/HappyPair/_selfplay-pair.ts 6 oddity
node scripts/run-engine-checks.mjs checks/modes/FightTheLandlord/_selfplay-ddz.ts 6 oddity
```

第三个参数为 `oddity` 时开启奇技模式，用于确认授予技能后不会让 AI 卡死。

## 二、点将（斗地主 / 欢乐成双）

选将阶段除本席位的小池外，还可以从**模式全池**任意选择武将。点将不改变奇技规则：开启奇技模式时仍需同时选定奇技，奇技同样可任选。

### 交互

- 每个己方席位标题右侧有「点将」按钮，未选定时可点。
- 弹窗列出模式全池，按 `generals.ts` 中 `GENERALS` 的定义顺序排列。
- 顶部搜索框按姓名（或武将 id）过滤；奇技可根据武将姓名（或武将id）或技能名称（或技能id）过滤。
- **玩家先选、AI 后选**：建局时 AI 不选将，点将弹窗里全池都可以点；人类席位全部确定后 AI 才补齐自己一方，且只在剩余武将里挑。
- 人类自己的两个席位之间仍然去重，已占用的武将会置灰并标注「已被选」。
- 标准模式：点将选中即提交；奇技模式：点将只记录为待选，选好奇技后点该列的「确认」。

### 规则

- 点将候选 = 该模式的武将池（乱斗池去掉文聘、诸葛瑾），两个模式一致。
- 场上不能重复：点将与普通选将共用同一份 `picked`，引擎侧拒绝重复提交；AI 补选时会跳过玩家已占用的武将。
- 点将不消耗额外次数，每个席位仍只能选一名武将。

### 实现位置

| 文件 | 职责 |
| --- | --- |
| `client/src/modes/HappyPair/pair-draft.ts` | `getPairPointPickPool()`：按 `GENERALS` 顺序排列的模式全池 |
| `client/src/modes/FightTheLandlord/landlord-draft.ts` | `getLandlordPointPickPool()` |
| `client/src/modes/HappyPair/pair-match.ts` | `pairPointPick()`：全池校验 + 重复校验 + 奇技 |
| `client/src/modes/FightTheLandlord/landlord-match.ts` | `landlordPointPick()` |
| `client/src/components/GeneralPicker.tsx` | 点将弹窗（搜索、置灰、技能名） |
| `client/src/engine/local-dispatch.ts` | 建局不跑 AI 选将；人类席位选完后才调 `aiPairDraft` / `aiLandlordDraft` |
| `client/src/modes/*/…PickPage.tsx` | 「点将」按钮与选中处理 |

落座时 `setupPairPlay` / `setupLandlordPlay` 先在本席位池里查武将，查不到再回落到点将池，因此点将选出的池外武才能正常创建实例；AI 选将读取队友已选武将时也走同样的兜底查找。

### 验证

```bash
npm run check   # 含 checks/modes/_checks-pointpick.ts
```

检查覆盖：点将池顺序、无重复、剔除项、建局时 AI 尚未选将、池外武将可选中、重复与池外武将（如经典池的曹操）被拒绝、非人类席位不可点将、人类选完后 AI 补齐且不重复、奇技模式下点将与奇技同时落位、奇技可任选。

---

## 相关文档

- 工程结构与命令：[arch-overview.md](arch-overview.md)
- 4v4 模式的禁选布阵：[mode-four-v-four.md](mode-four-v-four.md)