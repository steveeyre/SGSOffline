# 接手成本：第一阶段（命名与重复辅助）与第二阶段起步

按「先清机械成本，再动契约」的顺序，只处理不需要改技能行为的项：

- **共享摸牌 / 数装备**：在 `game-actions/damage-triggers.ts` 增加唯一实现 `drawToHand` / `drawCardsToHand`，
  由 `game-actions/damage.ts` 转出；删除乱斗池、来莺儿、SP姜维、诸葛果、庞宏/夏侯杰里的本地 `drawTo` /
  `drawCardsTo` / `drawToHand`，以及国照/王浚里的本地 `equipCount`、被动新技能里的本地 `equipCountOf`。
  语义保持原样（阵亡或张数 ≤ 0 直接返回，摸牌后加入手牌并返回实际摸到的牌）。
  `lord-more-skills.ts` 的本地 `drawToHand` 走的是 `drawCards` 而非带钩子的 `drawForGeneral`，未合并。
- **函数命名**：把「初始化局内状态」的 `init*` 统一改成 `init*State`（潜龙 / 洞赵谋略 / 承蕃标记 / 藏拙记录 /
  虚境尚誉），与依赖注入用的 `init*` 区分；历史批次名 `initBrawlBatch1220Skills` / `maybeBatch1220*` /
  `Batch37SkillDeps` / `initBatch37Skills` 改成按技能或武将命名的 `initLaiyingerSkills` / `maybeFeihuoRoundStart` /
  `maybeJinmingXianlveTurnStart` / `maybeJinmingZhaobingXiangxuEndPhase` / `maybeShenmeiActionStart` /
  `maybeZhuhuanPrepPhase` / `ZaozhiSkillDeps` / `initZaozhiSkills`。
- **技能地图补检查引用**：`npm run map:skills -- --id=...` 现在同时列出 `checks/` 里的完整 id 与后缀片段提及；
  `docs/design/arch-trigger-model.md` 的锚点表随 `npm run map:anchors` 刷新。

## 验证

| 项 | 结果 |
|---|---|
| `npx tsc --noEmit -p tsconfig.json` | 通过 |
| `npm run check -- naming-origin skill-map skill-packages doc-links` | 4 项全过 |
| `npm run check -- _checks-engine-rules _checks-brawl-state _checks-caomao-sp _checks-dongzhao _checks-sunquan-zhi _checks-skills-4b _checks-spec-optional-49` | 7 项全过 |
| `npm run check:selfplay:fast` | 20 局 0 失败；seed=1016 出现 1 次既有 `lusu_dimeng` 拒绝（与本次改动文件无关） |
| `npm run check:regression` | 6 局全部完成（exit 0）；胜方与步数与既有基线一致 |

第二阶段追加验证：

| 项 | 结果 |
|---|---|
| `npx tsc --noEmit -p tsconfig.json` | 通过（第二批迁移完成时；随后并行 WIP 引入 `targetGeneral` 未定义，见下行） |
| `npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages _checks-brawl-state` | 6 项全过（上下文基线不变） |
| `npm run check -- _context-keys-check _checks-core _checks-skill-asks _checks-skills-1 _checks-spec-optional-21 _legal-check naming-origin` | 18 项全过（陈珪 / 骆统迁移后） |
| `npm run check -- _context-keys-check _checks-caoren _checks-xingganning _checks-skills-2b _checks-skills-4 _checks-skills-5 _checks-skills-9 _checks-spec-optional-9 _checks-spec-optional-13 _checks-spec-optional-16 _checks-spec-optional-21 _checks-zero-assert legal-check naming-origin` | 15 项全过（第二批技能族迁移后） |
| `npm run check -- _context-keys-check _checks-jianggan-sp _checks-skills-12 _checks-zero-assert _checks-oddity _skill-offer-impl-check naming-origin` | 7 项全过（第三批技能族迁移后；`tsc` 仅剩并行 WIP 的 `targetGeneral` 报错） |
| `npm run check -- _checks-engine-rules` | 仅既有「突袭可指定敌方已公开手牌」失败（来自工作区未提交的突袭改动，与本次类型/访问器改动无关） |
| `npm run check:selfplay:fast` | 20 局 0 失败，`hashAgg=ef8bf716f50a0d5a`；seed=1016 仍为既有 `lusu_dimeng` 拒绝 |
| `npm run check:regression` | 两轮均 6 局全部完成（exit 0）；胜方与步数与既有基线一致（3v3 235/159 步，pair 98/163 步，ddz 129/179 步） |
| `npm run check:regression` / `check:selfplay:fast`（第二批迁移后重跑） | 并行 WIP 的 `targetGeneral` 修复后重跑：`tsc` 通过；`check:selfplay:fast` 20 局 0 失败、1 次既有 `lusu_dimeng` 拒绝（seed=1016），`hashAgg=42d24254e1a8f357`；`check:regression` 6 局全部完成（exit 0），胜方/步数为 3v3 warm 342、cool 159，pair warm 98、warm 163，ddz cool 129、cool 160——与早先基线的差异来自并行未提交改动，本次迁移只收窄类型与访问器，不改变结算 |
| 第三批迁移后验证 | `tsc` 通过；`npm run check -- _context-keys-check _checks-skills-1b _checks-skills-4 _checks-skills-11 _checks-skills-15 _checks-spec-optional-36 _checks-spec-optional-42 _checks-brawl-state legal-check naming-origin` 11 项全过（`_checks-ai-b` 仅并行 WIP 的 `zhangliang_jijun` / `zhangliang_fangtong` 权重未登记失败）；`check:selfplay:fast` 20 局 0 失败、1 次既有 `lusu_dimeng` 拒绝，`hashAgg=42d24254e1a8f357` 不变；`check:regression` 6 局 exit 0，结果与上一轮一致（3v3 warm 342、cool 159，pair warm 98、warm 163，ddz cool 129、cool 160） |
| 第四批迁移后验证 | `tsc` 通过；`npm run check -- _context-keys-check _checks-brawl-1221 _checks-skills-3b _checks-b22 _checks-skills-10 _checks-shan18 _checks-spec-optional-34 legal-check naming-origin skill-map skill-packages` 11 项全过；`check:selfplay:fast` 20 局 0 失败、1 次既有 `lusu_dimeng` 拒绝，`hashAgg=42d24254e1a8f357` 不变；`check:regression` 6 局 exit 0，结果与前两轮一致 |
| 第五批迁移后验证 | `tsc` 通过；`npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；`npm run check -- _checks-bianyue _checks-mifang _checks-shan18 _checks-skills-14 _checks-zero-assert _checks-otherwise _checks-phase-limit-95` 7 项全过；`check:selfplay:fast` 20 局 0 失败、1 次既有 `lusu_dimeng` 拒绝（seed=1016），`hashAgg=cc3fd169308170a4`（并行未提交改动导致相对上一轮变化）；`check:regression` 6 局全部完成（exit 0）：3v3 cool 256 / cool 169，pair warm 72 / warm 162，ddz cool 130 / cool 198（结果相对上一轮有变化，同时包含并行未提交改动，本次迁移只改类型访问器与 `PendingContext` 字段类型） |
| 第六批迁移后验证 | `tsc` 通过；`npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；`npm run check -- _checks-ruanyu _checks-xunyu-zu-luxun _checks-skills-5 _checks-skills-17 _checks-skills-31 _checks-brawl-1221 _checks-brawl-card _context-keys-check _legal-check` 9 项全过；`check:selfplay:fast` 20 局 0 失败、1 次既有 `lusu_dimeng` 拒绝（seed=1016），`hashAgg=cc3fd169308170a4` 不变；`check:regression` 6 局全部完成（exit 0）：3v3 cool 256 / cool 169，pair warm 72 / warm 162，ddz cool 130 / cool 198，与上一轮一致 |
| 第七批迁移后验证 | `tsc` 通过；`npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；`npm run check -- _checks-liufeng-sp _checks-liubei-shan _checks-jianggan-sp _checks-liubei-sp _checks-wutugu _checks-skills-19 _checks-skills-20 _checks-skills-21 _checks-spec-optional` 9 项全过（筛选顺带命中的 `_checks-spec-optional-3` 仅「辅汉」一项失败，与本批六个文件及类型访问器改动无关）；`check:selfplay:fast` 20 局 0 失败、1 次既有 `lusu_dimeng` 拒绝（seed=1016），`hashAgg=cc3fd169308170a4` 不变；`check:regression` 6 局全部完成（exit 0）：3v3 cool 256 / cool 213，pair warm 72 / warm 162，ddz cool 130 / cool 198（3v3-cool 步数相对上一轮变化，同时存在并行未提交改动） |
| 第八批迁移后验证 | `tsc` 通过；`npm run check -- _checks-wenqin _checks-zhongyan-zu _checks-skills-12 _checks-spec-optional-7 _checks-phase-limit-95 legal-check _context-keys-check naming-origin doc-links skill-map skill-packages` 11 项全过；`check:selfplay:fast` 20 局 0 失败、1 次既有 `lusu_dimeng` 拒绝（seed=1016），`hashAgg=cc3fd169308170a4` 不变；`check:regression` 首轮与自对弈并发时停在 `3v3-cool` 被 10 分钟上限停止，单独重跑 6 局全部完成（exit 0）：3v3 cool 256 / cool 213，pair warm 72 / warm 162，ddz cool 130 / cool 198，与上一轮一致 |
| 第九批迁移后验证 | `tsc` 通过；`npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；`npm run check -- _checks-brawl-1221 _checks-xiahourong _checks-yanfuren _checks-zhangjiao-shan _checks-skills-3b _checks-shan18 _checks-skills-14 _checks-spec-optional-50 _checks-ai-legality _checks-simayi-shen legal-check` 11 项全过；`check:selfplay:fast` 20 局 0 失败、1 次既有 `lusu_dimeng` 拒绝（seed=1016），`hashAgg=cc3fd169308170a4` 不变；`check:regression` 6 局全部完成（exit 0）：3v3 cool 256 / cool 213，pair warm 72 / warm 162，ddz cool 130 / cool 198，与上一轮一致 |
| 第十批迁移后验证 | `tsc` 通过；`npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；`npm run check -- _checks-brawl-state _checks-shan18 _checks-skills-17 _checks-skills-19 _checks-spec-optional-16 _checks-core _checks-zero-assert` 7 项全过；`check:selfplay:fast` 20 局 0 失败、1 次既有 `lusu_dimeng` 拒绝（seed=1016），`hashAgg=4db6492cec31da30`（相对上一轮变化，同时存在并行未提交改动，本次迁移只改类型访问器与读取收窄）；`check:regression` 6 局全部完成（exit 0）：3v3 cool 256 / cool 213，pair warm 72 / warm 162，ddz cool 130 / cool 198，与上一轮一致 |
| 第十一批迁移后验证 | `tsc` 通过；`npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；`npm run check -- _checks-brawl-1221 _checks-brawl-state _checks-phase-limit-95 _checks-skills-4b _checks-zhangfei-sp _skill-confirm-policy _checks-ai` 9 项全过；`check:selfplay:fast` 20 局 0 失败、2 次拒绝（既有 `lusu_dimeng` 与并行 WIP 引入的 `jiangwei_sp_youfu_tiaoxin`），`hashAgg=7f8368a6892dce12`（并行未提交改动导致相对上一轮变化）；`check:regression` 6 局全部完成（exit 0）：3v3 cool 256 / cool 213，pair warm 72 / warm 162，ddz cool 130 / cool 198，与上一轮一致 |
| 第十二批迁移后验证 | `tsc` 通过；`npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；`npm run check -- _checks-brawl-active _checks-brawl-damage _checks-brawl-hand _checks-brawl-phase _checks-brawl-state _checks-skills-1` 全过；`check:selfplay:fast` 20 局 0 失败、2 次既有拒绝（`lusu_dimeng` + 并行 WIP 的 `jiangwei_sp_youfu_tiaoxin`），`hashAgg=7f8368a6892dce12` 与上一轮一致；`check:regression` 6 局全部完成（exit 0）：3v3 cool 263 / cool 213，pair warm 72 / warm 162，ddz cool 130 / cool 198（3v3-warm 步数 256→263，期间并行 WIP 正在改 `ai-*.ts`） |
| 第十三批迁移后验证 | `tsc` 通过；`npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；`npm run check -- _checks-brawl-card _checks-brawl-state` 2 项全过；`check:selfplay:fast` 20 局 0 失败、2 次既有拒绝，`hashAgg=7f8368a6892dce12` 与上一轮一致；`check:regression` 6 局全部完成（exit 0）：3v3 cool 263 / cool 213，pair warm 72 / warm 162，ddz cool 130 / cool 198，与上一轮一致 |
| 第十四批迁移后验证 | `tsc` 通过；`npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；`npm run check -- _checks-brawl-state _checks-four` 2 项全过（`_variant-check` 的 `daqiao_jie_guose` 快照哈希漂移为并行 WIP 既有失败，本批未触碰大乔相关文件）；`check:selfplay:fast` 20 局 0 失败、2 次既有拒绝，`hashAgg=7f8368a6892dce12` 与上一轮一致；`check:regression` 6 局全部完成（exit 0）：3v3 cool 263 / cool 213，pair warm 72 / warm 162，ddz cool 130 / cool 198，与上一轮一致 |
| 第十五批迁移后验证 | `tsc` 通过；`npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；`npm run check -- _checks-generals-shared _checks-phase-limit-95 _checks-skills-2b _checks-engine-rules _checks-ai-legality` 5 项全过；`check:selfplay:fast` 20 局 0 失败、2 次既有拒绝，`hashAgg=7f8368a6892dce12` 与上一轮一致；`check:regression` 6 局全部完成（exit 0）：3v3 cool 263 / cool 213，pair warm 72 / warm 162，ddz cool 130 / cool 198，与上一轮一致 |
| 第十六批迁移后验证 | `tsc` 通过；`npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；`npm run check -- _checks-ai-legality _checks-generals-shared _checks-phase-limit-95 _checks-preselect-options _checks-skills-10 _checks-spec-optional-22 _skill-buttons-check _skill-map-check` 8 项全过；`check:selfplay:fast` 20 局 0 失败、2 次既有拒绝，`hashAgg=7f8368a6892dce12` 与上一轮一致；`check:regression` 6 局全部完成（exit 0）：3v3 cool 263 / cool 213，pair warm 72 / warm 162，ddz cool 130 / cool 198，与上一轮一致 |
| 第十七批迁移后验证 | `tsc` 通过；`npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；`npm run check -- _checks-ai-legality _checks-generals-shared _skill-spec-check _checks-simayi-shan` 4 项全过；`check:selfplay:fast` 20 局 0 失败、2 次既有拒绝，`hashAgg=7f8368a6892dce12` 与上一轮一致；`check:regression` 6 局全部完成（exit 0）：3v3 cool 263 / cool 213，pair warm 72 / warm 162，ddz cool 130 / cool 198，与上一轮一致 |
| 第十八批迁移后验证 | `tsc` 通过；`npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；`npm run check -- _checks-ai _checks-lusu-sp _checks-preselect-options _checks-wukuang _skill-buttons-check _skill-map-check _skill-spec-check` 9 项全过；`check:selfplay:fast` 20 局 0 失败、2 次既有拒绝，`hashAgg=7f8368a6892dce12` 与上一轮一致；`check:regression` 6 局全部完成（exit 0）：3v3 cool 263 / cool 213，pair warm 72 / warm 162，ddz cool 130 / cool 198，与上一轮一致 |
| 第十九批迁移后验证 | `tsc` 通过；`npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；`npm run check -- _checks-ai _checks-skills-28 _skill-spec-check` 5 项全过；`check:selfplay:fast` 20 局 0 失败、2 次既有拒绝，`hashAgg=7f8368a6892dce12` 与上一轮一致；`check:regression` 6 局全部完成（exit 0）：3v3 cool 263 / cool 213，pair warm 72 / warm 162，ddz cool 130 / cool 198，与上一轮一致 |
| 第二十批迁移后验证 | `tsc` 通过；`npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；`npm run check -- _checks-simayi-sp` 1 项全过；`check:selfplay:fast` 20 局 0 失败、2 次既有拒绝，`hashAgg=7f8368a6892dce12` 与上一轮一致；`check:regression` 6 局全部完成（exit 0）：3v3 warm 598 / cool 213，pair warm 72 / warm 162，ddz cool 130 / cool 198（运行期间并行 WIP 正在改 `turn-start-phase.ts` / `damage.ts` / `ai-*.ts` 等文件，3v3-warm 胜方在运行中被外部改动影响，其余 5 局与上一轮一致） |
| 第二十一批迁移后验证 | `tsc` 通过；基线 `npm run check -- _context-keys-check naming-origin doc-links skill-packages` 4 项全过，`_skill-map-check` 的锚点表因并行 WIP 在 `sunluban-jie-skills.ts` 新增两条钩子登记而漂移（与本批无关）；目标检查 `npm run check -- _checks-zhugeliang-sp _checks-skills-30 _checks-spec-optional-21 _pending-coverage-check` 4 项全过；`check:selfplay:fast` 20 局 0 失败、7 次拒绝（含并行 WIP 改 `xushao-jie-grants.ts` 带来的新拒绝 `xushao_jie_pingjian`），`hashAgg=28d0aa482f20cc9f` 因并行 WIP 正在改引擎与 `ai-*.ts` 而变化；`check:regression` 6 局全部完成（exit 0）：3v3 warm 598 / cool 213，pair cool 118 / cool 93，ddz warm 247 / warm 83（测试运行期间并行 WIP 仍在改 `sunluban-jie-skills.ts` / `card-play.ts` / `transient-marks.ts` 等文件） |
| 第二十二批迁移后验证 | `tsc` 通过；基线 `npm run check -- _context-keys-check naming-origin doc-links skill-packages` 4 项全过（`ctx-unprefixed.txt` 由 25 项降到 4 项：保留 2 个兼容旧声明 + 并行 WIP 新增的 `aocaiSource` / `aocaiUsableIds`，并重跑 `map:ctx:owner`），`_skill-map-check` 仍因并行 WIP 的钩子登记漂移；目标检查 `npm run check -- _checks-shan18 _checks-skills-17 _checks-skills-19 _checks-phase-limit-95` 4 项全过；`check:selfplay:fast` 20 局 0 失败、7 次拒绝（与第二十一批相同，`hashAgg=28d0aa482f20cc9f` 未因本批变化）；`check:regression` 6 局全部完成（exit 0）：3v3 warm 598 / cool 213，pair cool 118 / cool 93，ddz warm 247 / warm 83（与第二十一批一致）；`_checks-ai` 另有并行 WIP 的「乱斗池技能全部登记」既有失败 |
| 第二十三批迁移后验证 | `tsc` 通过；`npm run map:anchors` 刷新锚点表（并行 WIP 的 3 条钩子登记 + 地图说明一句）后，基线 `npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；目标检查 `npm run check -- _checks-weizi _checks-spec-optional-16 _checks-spec-optional-17 _checks-spec-optional-31` 4 项全过；`check:selfplay:fast` 20 局 0 失败、7 次拒绝，`hashAgg=28d0aa482f20cc9f` 与上一轮一致；`check:regression` 6 局全部完成（exit 0）：3v3 warm 598 / cool 213，pair cool 118 / cool 93，ddz warm 247 / warm 83，与上一轮一致 |
| 第二十四批迁移后验证 | `tsc` 通过；基线 `npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；目标检查 `npm run check -- _checks-brawl-card _checks-brawl-damage _checks-brawl-defs _checks-brawl-hand _checks-brawl-phase _checks-brawl-state` 6 项全过；`check:selfplay:fast` 20 局 0 失败、7 次拒绝，`hashAgg=28d0aa482f20cc9f` 与上一轮一致；`check:regression` 6 局全部完成（exit 0）：3v3 warm 598 / cool 213，pair cool 118 / cool 93，ddz warm 247 / warm 83，与上一轮一致 |
| 第二十五批迁移后验证 | `tsc` 通过；基线 `npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；目标检查 `npm run check -- _checks-xunshu-zu` 与 `npm run check -- _checks-ai` 均全过；`check:selfplay:fast` 20 局 0 失败、7 次拒绝，`hashAgg=28d0aa482f20cc9f` 与上一轮一致；`check:regression` 6 局全部完成（exit 0）：3v3 warm 598 / cool 213，pair cool 118 / cool 93，ddz warm 247 / warm 83，与上一轮一致 |
| 第二十六批迁移后验证 | `tsc` 通过；基线 `npm run check -- _context-keys-check naming-origin doc-links skill-map skill-packages` 5 项全过；目标检查 `npm run check -- _checks-buzhi _checks-skills-4b _checks-spec-optional-10 _checks-spec-optional-13 _checks-engine-rules _checks-ai` 8 项全过；`check:selfplay:fast` 20 局 0 失败、7 次拒绝，`hashAgg=28d0aa482f20cc9f` 与上一轮一致；`check:regression` 6 局全部完成（exit 0）：3v3 warm 598 / cool 213，pair cool 118 / cool 93，ddz warm 247 / warm 83，与上一轮一致 |

## 第二阶段起步（待响应上下文窄读取）

- **依赖注入接口命名**：`respond-batch.ts` / `respond-confirm.ts` 导出的 `initRespondBatchDeps` /
  `initRespondConfirmDeps` 改成 `InitRespondBatchDeps` / `InitRespondConfirmDeps`，与普通初始化函数 `init*` 区分。
- **类型化访问器**：`pending-context.ts` 新增 `SkillPendingContext<K>` 与 `skillPendingCtx(pending, '<skillId>')`，
  只暴露公共协议键（`SHARED_PENDING_KEYS`）与 `<skillId>_` 前缀字段；运行时仍复用 `pendingCtx()`，不改变上下文形状与扫描口径。
- **试点迁移**：`laiyinger-skills.ts` 的 `laiyinger_xiaowu` / `laiyinger_huaping` / `laiyinger_shawu`，
  `chengui-skills.ts` 的 `chengui_yingtu`、`luotong-skills.ts` 的 `luotong_jinjian`，
  以及 `caoren-skills.ts`（佯北）、`chenlin-skills.ts`（笔伐）、`huaman-skills.ts`（嬉战）、
  `madai-xing-skills.ts`（隐锋）、`simayi-shen-skills.ts`（放逐）、`xingganning-skills.ts`（射却）、
  `zhangchunhua-skills.ts`（绝情）、`zhangjiao-zhi-skills.ts`（众信）、
  `gongsunzan-mou-skills.ts`（交地 / 保京）、`jianggan-sp-skills.ts`（对辩）、
  `liuzhang-mou-skills.ts`（据土）、`luji-skills.ts`（怀橘）改用 `skillPendingCtx`，
  删掉私有字段的 `as ...` 断言；`resumeLuotongJinjian` 参数收窄为 `SkillPendingContext<'luotong_jinjian'>`。
  `caiwenji-jie-skills.ts`（断肠 / 曲终）、`jiangwei-sp-skills.ts`（幽复 / 崖柴 / 清谈 / 忠锷 / 谗逆 / 和洽 / 掠城 / 惑众）、
  `chengong-sp-skills.ts`（狭策 / 莽伏）、`caochong-sp-skills.ts`（称象）、`dengai-shan-skills.ts`（辟奇）、
  `chengpu-jie-skills.ts`（殷鉴）、`diaochan-sp-sizhi.ts`（死志）同样改用 `skillPendingCtx`。
  第五批迁移：`bianyue-skills.ts`（无胁）、`simalang-skills.ts`（去疾）、`sunliang-jie-skills.ts`（溃诛 / 掣政）、
  `yujin-jie-skills.ts`（镇军）、`zhoufei-kongsheng.ts`（箜声）、`zhugedan-shan-skills.ts`（坐瞻）、
  `liubian-skills.ts`（辖命）、`mifang-skills.ts`（火厄）、`sunjun-skills.ts`（备诛）、
  `wangjun-shan-skills.ts`（乘流）改用 `skillPendingCtx`，删掉私有字段的 `as ...` 断言；
  `PendingContext` 的 `mifang_huoe_pool` 由 `unknown[]` 收窄为 `Card[]`，并补登记 `mifang_huoe_targetIndex`。
  `SHARED_PENDING_KEYS` 增加 `candidateIndices`（共享询问协议键）。
  `docs/design/data-pending-context.md` 补「技能私有上下文的窄读取」一节。
  第六批迁移：`ruanyu-skills.ts`（兴作 / 妙弦）、`taishici-sp-skills.ts`（振锋）、
  `wangrong-skills.ts`（吉占 / 赋颂）、`zhangliao-mou-skills.ts`（突袭 / 登锋）、
  `xunyu-zu-luxun-skills.ts`（定安 / 抚宁 / 谄谀 / 从风）改用 `skillPendingCtx`，
  删掉私有字段、候选数组与目标下标的 `as ...` 断言；`zhangliao-mou-skills.ts` 保留入队扫描时的通用 `pendingCtx`
  仅用于读取共享 `skillId`。
  第七批迁移：`wutugu-skills.ts`（悍勇 / 巧对 / 推诚 / 清绝）、`liufeng-sp-skills.ts`（怀兵）、
  `liubiao-skills.ts`（自守 / 宗室）、`jianggan-sp-zongheng.ts`（纵横）、`liubei-sp-skills.ts`（乘变）、
  `liubei-shan-skills.ts`（积善）改用 `skillPendingCtx`，删掉候选数组、下标与私有字段的 `as ...` 断言；
  `finalizeHanyong` 的参数类型由 `Record<string, unknown>` 收窄为 `SkillPendingContext<typeof HANYONG>`；
  `liubei_shan_jishan` 的历史上下文键为无前缀 `jishan_*`，按字段前缀传 `'jishan'` 取窄类型。
  第八批迁移：`wenqin-skills.ts`（偕举）、`wenqin-kuangao.ts`（犷骜）、`machao-mou-skills.ts`（铁骑谋弈）、
  `yangfeng-mou-skills.ts`（逐波 / 挟势 / 歧抉）、`zhongyan-zu-skills.ts`（观骨 / 笔心）改用 `skillPendingCtx`，
  删掉私有字段、候选数组与目标下标的 `as ...` 断言；`zhongyan-zu-skills.ts` 的 `resumeBixinPhase` 参数收窄为
  `SkillPendingContext<typeof BIXIN>`；`PendingContext` 的 `zhangzhi_bixin_cardIds` 由 `string[]` 更正为 `string`
  （写入与读取都按单个虚拟牌 id 使用）。
  第九批迁移：`shu-zhangliang-skills.ts`（演算）、`zhangliao-shan-skills.ts`（突围）、`luoxian-sp-skills.ts`（果毅）、
  `yanfuren-skills.ts`（保城）、`xiahourong-skills.ts`（奋剑）、`zhenji-shan-skills.ts`（济乡）、
  `zhangjiao-shan-skills.ts`（相濡）改用 `skillPendingCtx`，删掉私有字段、候选数组与目标下标的 `as ...` 断言；
  `zhangjiao-shan-skills.ts` 的支付分支保留 `pendingCtx` 读取历史无前缀 `xiangru_*` 字段；
  `PendingContext` 的 `yanfuren_baocheng_cards` 由 `unknown[]` 收窄为 `Card[]`，并去掉 `zhenji_shan_jixiang_pass` 的重复断言。
  第十批迁移：`dongzhuo-jie-skills.ts`（横征选牌）、`sunluyu-skills.ts`（穆穆匹配器）、
  `guozhao-shan-skills.ts`（偏宠按 `pianchong` 字段前缀 / 尊位选目标）、`zhangjiao-shan-skills.ts`
  （相濡 / 惊雷剩余处理器按 `xiangru` / `jinglei` 字段前缀）、`zhenji-shan-skills.ts`（称贤按 `cx` 字段前缀）、
  `zhugeguo-skills.ts`（连战 / 骁决 / 辞虑 / 痛悼 / 残肆 / 佛宗 / 护驾 / 激将）改用 `skillPendingCtx`，
  删掉私有字段、候选数组与目标下标的 `as ...` 断言；`dongzhuo-jie-skills.ts` 的确认分支读取历史无前缀
  `skipAction`、`sunluyu-skills.ts` 的处理器读取历史无前缀 `areaOwnerIndex`、`guozhao-shan-skills.ts`
  的尊位选项分支读取 `zunwei_target`，三处保留 `pendingCtx` 混合读取。
  `zhugeliang-sp-skills.ts` 的上下文键均为无前缀驼峰（且未登记进 `PendingContext`），本批不迁移。
  第十一批迁移：`lord-skills.ts`（举才 / 激将 / 任能）、`lord-more-skills.ts`（勤王 / 兴衰 / 助势 / 制霸 / 黄天 / 暴虐）、
  `guanqiujian-skills.ts`（征荣，`targetIndex` 保留 `pendingCtx` 混合读取）、`panghong-xiahoujie-skills.ts`（评骘选牌）、
  `zhangliang-skills.ts`（集军 / 方统）、`lukang-shan-skills.ts`（筑围 / 匡谏，分别按 `zhuwei` / `kj` 字段前缀）、
  `rogue-skills.ts`（趁火打劫 / 推心置腹按 `rogue_*` 字段前缀，协议字段 `sourceGeneralIndex` / `targetIndex` / `count` 保留 `pendingCtx`）
  改用 `skillPendingCtx`，删掉私有字段、候选数组与目标下标的 `as ...` 断言。
  `dongbai-skills.ts`、`gaoding-skills.ts`、`huangfusong-skills.ts`、`huangzhong-shan-skills.ts`、`liuzan-skills.ts`、
  `menghuo-mou-skills.ts`、`sunziliufang-skills.ts`、`yangyi-skills.ts`、`simayi-shan-skills.ts`、`wangbi-skills.ts`
  仍有未登记进 `PendingContext` 的无前缀驼峰上下文字段（如 `lianzhuChoice` / `manyiDamageCands` / `cuifengCands` / `jixuSwapStage`），
  需先补契约登记，本批不迁移。
  第十二批迁移：`classic-extra-skills.ts`（突袭选牌 / 选目标，`maxPicks` 保留 `pendingCtx`）、
  `brawl-active-new-skills.ts`（滔乱 / 暗织 / 巧织）、`brawl-active-skills.ts`（讽言 / 营说 / 赋绘）、
  `brawl-hand-skills.ts`（督佐）、`brawl-damage-skills.ts`（望族 / 清约 / 蔽扦）、
  `brawl-phase-skills.ts`（传舆 / 摹画，按 `hulie_chuanyu` / `xuwen_mohua` 字段前缀）改用 `skillPendingCtx`，
  删掉私有字段与数组的 `as ...` 断言。
  `jiaxu-sp-skills.ts` 的 `mihuiPartnerIndex` 是未登记进 `PendingContext` 的无前缀驼峰键，本批不迁移；
  `brawl-card-skills.ts`、`brawl-passive-new-skills.ts` 留待下一批。
  第十三批迁移：`brawl-card-skills.ts`（扶援 / 庇部 / 催进 / 绮胄）、`brawl-passive-new-skills.ts`
  （擎北 / 凝准 / 蠹害 / 倾势 / 同礼 / 奢葬 / 霞泪 / 纫霜 / 事尊 / 胆卫 / 思泣 / 激峭 / 凶疑 / 蜜饴 / 寅君 /
  育贤 / 愍善 / 伺锋 / 帼武 / 揖让 / 附袭 / 豪义 / 礼赂 / 翊正 / 灵犀 / 知否 / 遁世）改用 `skillPendingCtx`，
  删掉 `as Record<string, any>` 与多数强制类型转换；`xuxin_yuxian_trigger` 的 `xuxin_yuxian_user` 未登记，
  保留 `pendingCtx` 混合读取。
  第十四批迁移：`laiyinger-skills.ts` 全部处理器改用 `skillPendingCtx`（`dongzhao_sp_xianlve` / `yuanshao_jie_luanji` /
  `diaochan_shen` 字段前缀 / `hejin_zhaobing` / `hejin_zhuhuan` / `yanrou_choutao` / `yuanshu_mou_xiaoshi`），
  删除 `as any` 与数组/数值断言，去掉不再使用的 `pendingCtx` 引入；`luanji` 的 `__luanjiVirtual` / `__luanjiHandCardId`、
  `shenmei` 的 `diaochan_shen_shenmei_mySuits`、`mimeng` 的 `__mimengCands` / `__mimengPicked`、
  `xiaoshi` 的 `__xiaoshiTargetIdxs` 等未登记伪键保留 `ctx as unknown as Record<string, unknown>` 混合读取。
  第十五批迁移：`liuzan-skills.ts`（力激选目标）改用 `skillPendingCtx(pending, LIJI)`，共享键 `candidateIndices`
  直接读取并删除 `(ctx as any)` 强转，`pendingCtx` 引入改为 `skillPendingCtx`。
  第十六批迁移（契约补齐 + 窄读取）：`jiaxu-sp-skills.ts`（`diaochan_sp_mihui_partnerIndex`）、`dongbai-skills.ts`
  （`dongbai_lianzhu_cardId` / `_choice` / `_ownerIndex` / `_phaseKey`）、`gaoding-skills.ts`（`gaoding_pantan_cardId` /
  `gaoding_manyi_damageCands` / `_drawCands` / `_startKingdom` / `_both`）、`huangzhong-shan-skills.ts`
  （`huangzhong_shan_cuifeng_cands`）、`menghuo-mou-skills.ts`（`menghuo_mou_jixu_swapStage` / `_targetIndex` / `_damageName`）
  共 14 个字段登记进 `PendingContext` 并把读写键改为技能前缀，全部处理器改用 `skillPendingCtx` 并删掉 `as any`；
  被并行 WIP 的 AI 文件仍读取的旧键（`lianzhuOwnerIndex`、`manyiDamageCands`、`manyiDrawCands`、`cuifengCands`、
  `jixuSwapStage`、`jixuDamageName`）保留兼容写点，收口后删除。上下文键改名同步把 `RESUME_VERSION` 从 24 升到 25。
  第十七批迁移（契约补齐 + 窄读取）：`huangfusong-skills.ts`（`huangfusong_yanjing_cands` / `huangfusong_fenyue_form`）、
  `sunziliufang-skills.ts`（`sunziliufang_qinshen_count` / `sunziliufang_weidang_x` / `sunziliufang_weidang_useCardId`）、
  `yangyi-skills.ts`（`yangyi_xiaan_cands` / `yangyi_xiaan_slashCount` / `yangyi_xiaan_ownerIndex`）共 8 个字段登记进
  `PendingContext` 并改为技能前缀，处理器改用 `skillPendingCtx` 并删掉 `as any`；`simayi-shan-skills.ts` 删掉了从未被写入的
  `tuiguCands` 死回退并改用 `skillPendingCtx(pending, TUIGU)`；被并行 WIP 的 AI 或检查读取的旧键
  （`yanjingCands`、`fenyueForm`、`xiaanCands`、`xiaanOwnerIndex`）保留兼容写点。上下文键改名同步把 `RESUME_VERSION` 从 25 升到 26。
  第十八批迁移（契约补齐 + 窄读取）：`lusu-sp-skills.ts`（`lusu_sp_zhenji_stage` / `lusu_sp_mengmo_targetIndex`，
  `skipAction` 仍读 `pendingCtx(pending).skipAction`；同步更新 `_checks-lusu-sp.ts` 的断言与构造键）、
  `wukuang-skills.ts`（`wukuang_lianzhu_target` / `zhugeliang_shi_kongcheng_cardId` / `_userIndex` / `_targetIndex` /
  `xiangchong_weilv_slot`），处理器改用 `skillPendingCtx`，`维律` 的共享 `targetIndex` 回退仍读 `pendingCtx(pending).targetIndex`；
  顺带删掉 `yuanlvRound` / `tongshangRound` / `kongchengStage` 三个无人读取的上下文写入与 `void ctx` 占位。
  上下文键改名同步把 `RESUME_VERSION` 从 26 升到 27。
  第十九批迁移（契约补齐 + 窄读取）：`yuanshao-sp-skills.ts`（`yuanshao_sp_huimeng_cardId` / `_userIndex` / `_targetIndex`，
  删除无人读取的 `huimengStage` 写入及 `ctx as any` 解构）、`zhongyao-sp-skills.ts`（`zhongyao_sp_huomo_pickCardId` /
  `zhongyao_sp_huomo_name` / `zhongyao_sp_zuoding_cardId` / `_userIndex` / `_targetIndex`，共享 `targetIndex` 回退仍读
  `pendingCtx(pending).targetIndex`），8 个字段登记进 `PendingContext`，处理器改用 `skillPendingCtx` 并删掉 `as any`；
  本批无兼容别名。上下文键改名同步把 `RESUME_VERSION` 从 27 升到 28。
  第二十批迁移（契约补齐 + 窄读取）：`simayi-sp-skills.ts`（`simayi_sp_xumou_cardId` / `simayi_sp_fuxiao_cardId` /
  `simayi_sp_fuxiao_userIndex` / `simayi_sp_fuxiao_targetIndices` / `simayi_sp_xuying_heal_amount`），5 个字段登记进
  `PendingContext`，蓄谋/伏枭/蓄逆三组处理器改用 `skillPendingCtx`，蓄逆回复量的 `Number(... as Record<string, any>)`
  改为直接读类型化字段，共享 `targetIndex` 回退仍读 `pendingCtx(pending).targetIndex`；删除无人读取的
  `fuxiaoTargetIndex` 与 `xuyingCount` 写入。本批无兼容别名。上下文键改名同步把 `RESUME_VERSION` 从 28 升到 29。
  第二十一批迁移（契约补齐 + 窄读取）：`zhugeliang-sp-skills.ts` 共 21 个字段登记进 `PendingContext` 并改为技能族前缀
  （并驱 `zhugeliang_sp_bingqu_*` / 燔心 `zhugeliang_sp_fanxin_*` / 醉锋 `zhouyu_mou_zuifeng_*` /
  新生 `zuoci_jie_xinsheng_skillIds` / 奋威 `ganning_sp_fenwei_*` / 荡尘 `dingfeng_xing_dangchen_*` /
  尊谏 `zhugejin_xing_zunjian_ownerIndex` / 弘雅 `zhugejin_xing_hongya_use`），全部处理器改用 `skillPendingCtx`
  并删掉 `as Record<...>` / `as any` 读取；删除无人读取的 `bingquDeclareBy` / `fanxinStart` / `yihunSetup` /
  `hongyaCandidateCount` 写入；被并行 WIP 的 AI 仍读取的旧键 `zuifengSuit` / `zuifengTargetIndex` /
  `hongyaUse` 保留兼容写点，收口后删除。上下文键改名同步把 `RESUME_VERSION` 从 29 升到 30。
  第二十二批迁移（历史无前缀字段收尾）：把 24 个旧前缀字段改为技能 id 前缀并登记进 `PendingContext`：
  `pianchong_*` / `zunwei_target` → `guozhao_shan_pianchong_*` / `guozhao_shan_zunwei_target`，
  `cx_*` → `zhenji_shan_chengxian_*`，`jishan_*` → `liubei_shan_jishan_*`，
  `xiangru_*` / `jinglei_*` → `zhangjiao_shan_xiangru_*` / `zhangjiao_shan_jinglei_*`，
  `zhuwei_*` / `kj_cardId` → `lukang_shan_zhuwei_*` / `lukang_shan_kuangjian_cardId`，对应处理器全部改用
  `skillPendingCtx`。被并行 WIP 的 AI 读取的旧键 `jishan_targetIndex` / `jishan_amount` / `xiangru_targetIndex` /
  `xiangru_self` / `jinglei_cands` / `zhuwei_cands` 保留兼容写点；`jinglei_targetIndex` 与 `zhuwei_src` 因
  `ai-respond-targets.ts` 按 `PendingContext` 直接读取而保留 deprecated 声明。`ctx-unprefixed.txt` 由 25 项降到 4 项
  （2 个自身保留 + 并行 WIP 新增的 `aocaiSource` / `aocaiUsableIds`），并重跑 `map:ctx:owner`。
  上下文键改名同步把 `RESUME_VERSION` 从 30 升到 31。
  上下文映射收口：`scripts/audit/context-map.mjs` 改为与 `_context-keys-check` 同口径，只取 `PendingContext`
  本体字段（排除 `PendingSkillOption` / `ShefuResumeContext` 的 4 个字段误报）；并行 WIP 已将 `aocai*` 改为
  `zhugeke_aocai_*` 前缀，`ctx-unprefixed.txt` 经 `npm run map:ctx -- --write` 收敛到 2 项
  （`jinglei_targetIndex` / `zhuwei_src`，待 `ai-respond-targets.ts` 收口后删除），`npm run map:ctx` 待还列表与基线
  差量归零，并重跑 `map:ctx:owner`；收尾 `doc-links naming-origin _context-keys-check` 3 项通过。
  第二十三批迁移（继续窄读取）：`weizi-skills.ts` 新增 4 个契约字段并改用 `skillPendingCtx`：
  `weizi_yuanzi_targetIndex`、`weizi_liejie_attackerIndex`、`weizi_liejie_red`、`menghuo_jie_zaiqi_count`；
  界孟获祸首选牌处理器改读已声明的 `menghuo_jie_huoshou_*` 字段；同步把 `_checks-weizi.ts` 的旧键 `zaiqiCount`
  改成 `menghuo_jie_zaiqi_count`；被 `ai-skill-option.ts` 读取的 `yuanziTargetIndex` 保留兼容写点。
  上下文键改名同步把 `RESUME_VERSION` 从 31 升到 32。另刷新锚点表以纳入并行 WIP 新增的钩子登记。
  第二十四批迁移（乐綝 / 张虎窄读取）：`lechen-zhanghu-skills.ts` 新增 10 个契约字段并登记 `PendingContext`：
  `lechen_porui_candidates`、`lechen_porui_give_target`、`lechen_porui_give_count`、`zhanghu_cuijian_give_target`、
  `zhanghu_cuijian_give_count`、`lechen_empower_extra_cardId` / `_casterIndex` / `_baseTargets` / `_extra` /
  `_targetIndex`；7 个处理器与 1 个自动执行回调全部改用 `skillPendingCtx`，删掉 `pending.context as Record`
  与 `rawCtx as Record` 读取；`lechen_give_*` / `zhanghu_give_*` / `lechen_extra_*` 分别改名为
  `lechen_porui_give_*` / `zhanghu_cuijian_give_*` / `lechen_empower_extra_*`，并删除无人读取的
  `lechen_porui_turn` 写入及随之无用的 `turn` 局部量；`_checks-brawl-phase.ts` 读取的
  `lechen_porui_candidates` 键名不变，本批无兼容别名。上下文键改名同步把 `RESUME_VERSION` 从 32 升到 33。
  第二十五批迁移（族荀淑 / 族荀灌窄读取）：`xunshu-zu-skills.ts` 新增 8 个契约字段并登记 `PendingContext`：
  `xunshu_zu_shenjun_ids` / `_name` / `_names` / `_trick` / `_suit` / `_value`、`xunguan_zu_dunji_cardId` /
  `_ownerIdx`；6 个处理器全部改用 `skillPendingCtx`，删掉 `pending.context as Record` 读取及选项 `as any`；
  被并行 WIP 的 AI 读取的旧键 `shenjunIds`（`ai-respond/skill-activate-confirm.ts`）、`shenjunNames`
  （`ai-skill-option.ts`）、`shenjunTrick`（`ai-respond-targets.ts`）保留兼容写点；`_checks-ai.ts` 两处
  神君夹具同步补上新键（保留旧键供 AI 读取）。上下文键改名同步把 `RESUME_VERSION` 从 33 升到 34。
  第二十六批迁移（步骘窄读取）：`buzhi-skills.ts` 新增 4 个契约字段并登记 `PendingContext`：
  `buzhi_hongde_candidates` / `buzhi_hongde_action`、`buzhi_dingpan_ownerIndex` / `buzhi_dingpan_targetIndex`；
  5 个处理器全部改用 `skillPendingCtx`，删掉 `pending.context as Record` 读取；共享 `count` 改读类型化字段；
  同步更新 `_checks-skills-4b.ts` 的弘德夹具键名与 `_checks-ai.ts` 两处定叛上下文键；本批无兼容别名。
  上下文键改名同步把 `RESUME_VERSION` 从 34 升到 35。

旧键兼容清理（工作区已有未提交 AI 代码收口）：`ai-respond/skill-activate-confirm.ts`、`ai-skill-option.ts`、
  `ai-respond-targets.ts` 全部改用新键读取；删除 12 个技能文件里的旧键兼容写点与相关注释；删除
  `pending-context.ts` 中 deprecated 的 `jinglei_targetIndex` / `zhuwei_src`；重跑 `npm run map:ctx -- --write`
  与 `map:ctx:owner`，`ctx-unprefixed.txt` 归零、`ctx-owner.tsv` 仅剩表头；同步更新
  `_checks-ai.ts` / `_checks-xunshu-zu.ts` / `_checks-ai-legality.ts` / `_checks-generals-shared.ts` 夹具；
  `zhangjiao_shan_xiangru_self` 改由 `xrTarget === self` 等价推导并删除无用局部量。上下文键收敛同步把
  `RESUME_VERSION` 从 35 升到 36。清理验证：`tsc` 通过；基线 5 项通过；目标检查 26 个 shard 通过
  （`_pending-coverage-check` 因工作区既有未提交 `zhugeke_aocai ← dodge-response.ts:103` 失败，与本轮无关）；
  `check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f`；`check:regression` 6 局结果一致。
  第二十七批迁移（昌豨 / 刘兰芝窄读取）：`changxi-skills.ts` 新增 8 个契约字段并登记 `PendingContext`：
  `changxi_fance_action` / `_suit` / `_value`、`liulanzhi_xiangfu_generalIndex` / `_targetIndex` / `_d0` /
  `_remain` / `_receiverIndex`；5 个处理器/询问上下文全部改用 `skillPendingCtx`，旧键
  `fanceAction` / `fanceSuit` / `fanceValue` / `xiangfuGeneralIndex` / `xiangfuTargetIndex` / `xiangfuD0` /
  `xiangfuRemain` / `xiangfuReceiverIndex` 全部改名；本批无兼容别名、无旧键外部引用；剩余 2 处 `as Record<`
  为装备表类型断言而非 pending 上下文读取。上下文键改名同步把 `RESUME_VERSION` 从 36 升到 37。
  验证：`tsc` 通过；基线 5 项通过；目标检查 `_checks-preselect-options _checks-xunshu-zu _skill-buttons-check` 通过；
  `check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；`check:regression`
  6 局结果一致（3v3 warm 598 / cool 213、pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第二十八批迁移（界孙鲁班窄读取）：`sunluban-jie-skills.ts` 新增 10 个契约字段并登记 `PendingContext`：
  谮毁 `sunluban_jie_zengling_ownerIndex` / `_chooserIndex` / `_targetIndices` / `_cardId` / `_extra`，
  骄矜 `sunluban_jie_jiaojin_ownerIndex` / `_userIndex` / `_cardId` / `_targetIndices` / `_extra`；
  5 个处理器全部改用 `skillPendingCtx`，删掉 5 处 `pending.context as Record` 读取，旧驼峰键
  `sunlubanJieZengling*` / `sunlubanJieJiaojin*` 上下文键全部改名，本批无兼容别名、无旧键外部引用。
  上下文键改名同步把 `RESUME_VERSION` 从 37 升到 38。验证：`tsc` 通过；基线 5 项通过；
  目标检查 `_checks-sunluban-jie _variant-check` 通过；`check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、
  `hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致（3v3 warm 598 / cool 213、
  pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第二十九批迁移（族王沈窄读取）：`wangchen-zu-skills.ts` 复用已有 `wangchen_zu_anran_kind`，新增并登记
  `wangchen_zu_gaobian_slashId`；4 个处理器全部改用 `skillPendingCtx`，删掉 4 处 `pending.context as Record`
  读取，旧键 `gaobianSlashId` 改名为 `wangchen_zu_gaobian_slashId`；`maxPicks` 为前端通用多选协议字段
  （`board-target.tsx` 直接读取），保留写入并改用类型化的 `pendingCtx(pending).maxPicks` 读取；同步清理
  `_checks-wangchen-zu.ts` 的 `context as any` 读取；本批无兼容别名。上下文键改名同步把 `RESUME_VERSION`
  从 38 升到 39。验证：`tsc` 通过；基线 5 项通过；目标检查 `_checks-wangchen-zu _checks-spec-optional-17
  _archetypes-check` 通过；`check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；
  `check:regression` 6 局结果一致（3v3 warm 598 / cool 213、pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第三十批迁移（张翼窄读取）：`zhangyi-skills.ts` 新增并登记 3 个契约字段：`zhangyi_murui_slot` /
  `zhangyi_murui_cardId` / `zhangyi_aoren_cardId`；暮锐与鏖刃共 4 个处理器全部改用 `skillPendingCtx`，
  删掉 4 处 `pending.context as Record` 读取，旧键 `muruiSlot` / `muruiCardId` / `aorenCardId` 上下文读写全部改名；
  同步把 `_checks-xunshu-zu.ts` 的暮锐夹具从 `context as any` 改为 `pendingCtx(mrAsk).zhangyi_murui_slot`；
  本批无兼容别名。上下文键改名同步把 `RESUME_VERSION` 从 39 升到 40。验证：`tsc` 通过；基线 5 项通过；
  目标检查 `_checks-xunshu-zu _checks-skills-3b` 通过；`check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、
  `hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致（3v3 warm 598 / cool 213、
  pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第三十一批迁移（甘夫人窄读取）：`ganfuren-skills.ts` 复用已有 `ganfuren_zhijie_target` /
  `ganfuren_shushen_kind` / `ganfuren_shushen_candidates`，新增并登记 `ganfuren_zhijie_owner` /
  `ganfuren_zhijie_count`；智诫与淑慎共 4 个处理器全部改用 `skillPendingCtx`，删掉 4 处
  `pending.context as Record` 读取；队列查重两处 `context as Record<string, unknown>` 改为直接可选读取；
  本批无键改名与兼容别名，AI 读取的既有键名保持不变。上下文键补齐同步把 `RESUME_VERSION` 从 40 升到 41。
  验证：`tsc` 通过；基线 5 项通过；目标检查 `_checks-brawl-damage _checks-brawl-hand _checks-brawl-state
  _checks-brawl-phase` 通过；`check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；
  `check:regression` 6 局结果一致（3v3 warm 598 / cool 213、pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第三十二批迁移（SP张飞 / 星孙尚香窄读取）：`zhangfei-sp-skills.ts` 新增并登记 4 个契约字段：
  暴喝 `zhangfei_sp_baohe_actor` / `_targets` / `_resumeActor`，闺忌 `sunshangxiang_xing_guiji_actor`；
  3 个处理器全部改用 `skillPendingCtx`，删掉 3 处 `pending.context as Record` 读取，旧键
  `baoheActor` / `baoheTargets` / `baoheResumeActor` / `guijiActor` 全部改名；本批无兼容别名、无旧键外部引用。
  上下文键改名同步把 `RESUME_VERSION` 从 41 升到 42。验证：`tsc` 通过；基线 5 项通过；目标检查
  `_checks-zhangfei-sp` 通过；`check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；
  `check:regression` 6 局结果一致（3v3 warm 598 / cool 213、pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第三十三批迁移（管亥窄读取）：`guanhai-skills.ts` 新增并登记 3 个契约字段：`guanhai_youque_ownerIndex` /
  `guanhai_youque_targetIndex` / `guanhai_youque_erId`；卸尾与诱阙共 3 个处理器全部改用 `skillPendingCtx`，
  删掉 3 处 `pending.context as Record` 读取，旧键 `guanhaiOwnerIndex` / `guanhaiTargetIndex` / `guanhaiErId`
  全部改名；本批无兼容别名、无旧键外部引用。上下文键改名同步把 `RESUME_VERSION` 从 42 升到 43。
  验证：`tsc` 通过；基线 5 项通过；目标检查 `_checks-guanhai _checks-skills-4b _archetypes-check
  _checks-ai-b` 通过；`check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；
  `check:regression` 6 局结果一致（3v3 warm 598 / cool 213、pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第三十四批迁移（宝物牌窄读取）：`treasures.ts` 新增并登记 4 个契约字段：`zhaogu_mirror_nature` /
  `zhaogu_mirror_trick` / `zhaogu_mirror_suit` / `zhaogu_mirror_value`；玉玺选目标与照骨镜两个选目标处理器
  共 3 个处理器改用 `skillPendingCtx`，删掉 3 处 `pendingCtx(pending) as Record<string, unknown>` 读取，
  旧键 `zhaogu_nature` / `zhaogu_trick` / `zhaogu_suit` / `zhaogu_value` 改名；照骨镜的询问改为字面量
  `skillId: 'zhaogu_mirror'` 并在 `_skill-id-data.ts` 的 `MECHANIC_IDS` 登记（与玉玺的 `yuxi_zhibi_target`
  同口径，装备效果而非武将技能）；本批无兼容别名、无旧键外部引用。上下文键改名同步把 `RESUME_VERSION`
  从 43 升到 44。验证：`tsc` 通过；基线 5 项 + `_skill-id-check` 通过；目标检查 `_checks-treasures` 通过；
  `check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；`check:regression`
  6 局结果一致（3v3 warm 598 / cool 213、pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第三十五批迁移（SP刘琦窄读取）：`liuqi-sp-skills.ts` 新增并登记 3 个契约字段：问计
  `liuqi_sp_wenji_owner` / `liuqi_sp_wenji_target` / `liuqi_sp_wenji_category`；问计选目标、交牌、二选一
  共 3 个处理器改用 `skillPendingCtx`，删掉 3 处 `pending.context as Record` 读取，旧键
  `wenjiOwner` / `wenjiTarget` / `wenjiCategory` 全部改名；`_checks-liuqi-sp.ts` 夹具同步改用
  `pendingCtx(choice).liuqi_sp_wenji_category`；本批无兼容别名、无旧键外部引用。上下文键改名同步把
  `RESUME_VERSION` 从 44 升到 45。验证：`tsc` 通过；基线 5 项通过；目标检查
  `_checks-liuqi-sp _checks-ex-tricks` 通过；`check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、
  `hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致（3v3 warm 598 / cool 213、
  pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第三十六批迁移（SP文鸯窄读取）：`wenyang-sp-skills.ts` 新增并登记 2 个契约字段：覆阵
  `wenyang_sp_fuzhen_candidates` / `wenyang_sp_fuzhen_picks`；发起询问、选目标、秘密选择共 3 个处理器
  改用 `skillPendingCtx`，删掉 3 处 `pending.context as Record` 读取，旧键 `fuzhenCandidates` /
  `fuzhenPicks` 全部改名；本批无兼容别名、无旧键外部引用。上下文键改名同步把 `RESUME_VERSION`
  从 45 升到 46。验证：`tsc` 通过；基线 5 项通过；目标检查 `_checks-wenyang-sp` 通过；
  `check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；`check:regression`
  6 局结果一致（3v3 warm 598 / cool 213、pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第三十七批迁移（SP关羽窄读取）：`guanyu-sp-skills.ts` 新增并登记 4 个契约字段：武圣
  `guanyu_sp_wusheng_candidates`，义绝 `guanyu_sp_yijue_ownerIndex` / `guanyu_sp_yijue_queue` /
  `guanyu_sp_yijue_at`；武圣确认、武圣选目标、义绝确认共 3 个处理器改用 `skillPendingCtx`，删掉 3 处
  `pending.context as Record` 读取，旧键 `wushengCandidates` / `yijueOwnerIndex` / `yijueQueue` /
  `yijueAt` 全部改名；本批无兼容别名、无旧键外部引用。上下文键改名同步把 `RESUME_VERSION` 从 46 升到 47。
  验证：`tsc` 通过；基线 5 项通过；目标检查 `_checks-guanyu-sp _checks-spec-optional-22` 通过；
  `check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；`check:regression`
  6 局结果一致（3v3 warm 598 / cool 213、pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第三十八批迁移（朱绩窄读取）：`zhuji-skills.ts` 新增并登记 1 个契约字段：竭逐 `zhuji_jiezhu_x`；
  竭逐选牌与竭逐选目标共 2 个处理器改用 `skillPendingCtx`，删掉 2 处 `pending.context as Record`
  读取，旧键 `jiezhuX`（上下文键）改名，牌上的 `card.jiezhuX` 为结算临时标记保持不变；本批无兼容别名、
  无旧键外部引用。上下文键改名同步把 `RESUME_VERSION` 从 47 升到 48。验证：`tsc` 通过；基线 5 项通过；
  目标检查 `_checks-zhuji` 通过；`check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、
  `hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致（3v3 warm 598 / cool 213、
  pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第三十九批迁移（张裕窄读取）：`zhangyu-skills.ts` 的相谶选目标与相谶三选一 2 个处理器改用
  `skillPendingCtx`，删掉 2 处 `pending.context as Record` 读取；两处只读公共协议键
  `candidateIndices` / `options`，无私有上下文键、无键改名，故未新增字段、未改 `RESUME_VERSION`。
  验证：`tsc` 通过；基线 5 项通过；目标检查 `_checks-zhangyu` 通过；`check:selfplay:fast` 20 局 0 失败、
  7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致
  （3v3 warm 598 / cool 213、pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第四十批迁移（曹真窄读取）：`caozhen-skills.ts` 登记来源键 `caozhen_zhendi_from` 并改名
  `caozhenZhendiFrom`；镇敌选目标、明伐选目标共 2 个处理器改用 `skillPendingCtx`，删掉 2 处
  `pending.context as Record` 读取；顺带删除两处只写不读的上下文键 `caozhenZhendiOwner` / `mingfaOwner`
  （全仓库无读取方）；`_checks-caozhen.ts` 夹具同步改用 `pendingCtx(ask).caozhen_zhendi_from`；
  本批无兼容别名、无旧键外部引用。上下文键改名同步把 `RESUME_VERSION` 从 48 升到 49。验证：`tsc` 通过；
  基线 5 项通过；目标检查 `_checks-caozhen` 通过；`check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、
  `hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致（3v3 warm 598 / cool 213、
  pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第四十一批迁移（SP于禁窄读取）：`yujin-sp-skills.ts` 新增并登记 7 个契约字段：厉行
  `yujin_sp_lixing_cardId` / `_cardIdx` / `_userIndex` / `_targetIndices` / `_voidIndices` /
  `_resumeExtra`，贪生 `yujin_sp_tansheng_skipperIndex`；厉行确认与贪生确认 2 个处理器改用
  `skillPendingCtx`，删掉 2 处 `pending.context as Record` 读取，旧键全部改名；`ai-skill-option.ts`
  的 AI 读取同步改为 `yujin_sp_lixing_voidIndices`；`_checks-yujin-sp.ts` 夹具改用 `pendingCtx`；
  本批无兼容别名、无旧键外部引用。上下文键改名同步把 `RESUME_VERSION` 从 49 升到 50。验证：`tsc` 通过；
  基线 5 项通过；目标检查 `_checks-yujin-sp` 通过；`check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、
  `hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致（3v3 warm 598 / cool 213、
  pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第四十二批迁移（徐盛窄读取）：`xusheng-skills.ts` 新增并登记 2 个契约字段：破军
  `xusheng_pojun_targetIndex` / `xusheng_pojun_limit`；破军选目标与破军选牌共 2 个处理器改用
  `skillPendingCtx`，删掉 2 处 `pending.context as Record` 读取，旧键 `pojunTargetIndex` / `pojunLimit`
  全部改名；本批无兼容别名、无旧键外部引用。上下文键改名同步把 `RESUME_VERSION` 从 50 升到 51。
  验证：`tsc` 通过；基线 5 项通过；目标检查 `_checks-xusheng` 通过；`check:selfplay:fast` 20 局 0 失败、
  7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致
  （3v3 warm 598 / cool 213、pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第四十三批迁移（司马昭窄读取）：`simazhao-skills.ts` 的谦吞选目标与威肆选目标 2 个处理器改用
  `skillPendingCtx`，删掉 2 处 `pending.context as any` 读取；两处只读公共协议键 `candidateIndices`，
  无私有上下文键、无键改名，故未新增字段、未改 `RESUME_VERSION`。验证：`tsc` 通过；基线 5 项通过；
  目标检查 `_checks-zhangfei-sp` 通过；`check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、
  `hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致（3v3 warm 598 / cool 213、
  pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第四十四批迁移（势魏延窄读取）：`weiyan-shi-skills.ts` 新增并登记 2 个契约字段：饮战
  `weiyan_shi_yinzhan_targetIndex` / `weiyan_shi_yinzhan_chenshi`；壮誓确认与饮战弃牌 2 个处理器改用
  `skillPendingCtx`，删掉 2 处 `pending.context as Record` 读取，旧键 `yinzhanTargetIndex` /
  `yinzhanChenshi` 全部改名；`ai-respond-targets.ts` 的 AI 读取同步改为 `weiyan_shi_yinzhan_targetIndex`；
  本批无兼容别名、无旧键外部引用。上下文键改名同步把 `RESUME_VERSION` 从 51 升到 52。验证：`tsc` 通过；
  基线 5 项通过；目标检查 `_checks-weiyan-shi` 通过；`check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、
  `hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致（3v3 warm 598 / cool 213、
  pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第四十五批迁移（张任窄读取）：`zhangren-caofang-skills.ts` 新增并登记 1 个契约字段：穿心
  `zhangren_chuanxin_actor`；穿心确认处理器改用 `skillPendingCtx`，删掉 1 处 `pending.context as Record`
  读取，旧键 `chuanxinActor` 改名；本批无兼容别名、无旧键外部引用。上下文键改名同步把
  `RESUME_VERSION` 从 52 升到 53。验证：`tsc` 通过；基线 5 项通过；目标检查 `_checks-zhangfei-sp`
  通过；`check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；
  `check:regression` 6 局结果一致（3v3 warm 598 / cool 213、pair cool 118 / cool 93、
  ddz warm 247 / warm 83）。
  第四十六批迁移（田丰窄读取）：`tianfeng-skills.ts` 新增并登记 1 个契约字段：刚谏
  `tianfeng_gangjian_activeIndex`；刚谏确认处理器改用 `skillPendingCtx`，删掉 1 处
  `pending.context as Record` 读取，旧键 `gangjianActiveIndex` 改名；`ai-skill-option.ts`
  的 AI 读取同步改为 `tianfeng_gangjian_activeIndex`；本批无兼容别名、无旧键外部引用。
  上下文键改名同步把 `RESUME_VERSION` 从 53 升到 54。验证：`tsc` 通过；基线 5 项通过；
  目标检查 `_checks-tianfeng` 通过；`check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、
  `hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致（3v3 warm 598 / cool 213、
  pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第四十七批迁移（轻袭弃牌窄读取）：`skill-asks-branches.ts` 新增并登记 1 个契约字段：
  `qingxi_discard_targetIndex`；轻袭弃牌处理器改用 `skillPendingCtx`，删掉 1 处
  `pending.context as Record` 读取，旧键 `qingxi_targetIndex` 改名；本批无兼容别名、无旧键外部引用。
  上下文键改名同步把 `RESUME_VERSION` 从 54 升到 55。验证：`tsc` 通过；基线 5 项通过；
  目标检查 `_checks-skills-1 _checks-spec-optional-8` 通过；`check:selfplay:fast` 20 局 0 失败、
  7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致
  （3v3 warm 598 / cool 213、pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第四十八批迁移（吉平窄读取）：`jiping-skills.ts` 的指誓确认与队列查重 2 处 `context as Record`
  改用 `pendingCtx`；键名 `jiping_zhishi_owner` 已是登记字段，无键改名、未改 `RESUME_VERSION`。
  验证：`tsc` 通过；基线 5 项通过；目标检查 `_checks-brawl-1221` 通过；`check:selfplay:fast`
  20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致
  （3v3 warm 598 / cool 213、pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第四十九批迁移（别君窄读取）：`sunquan-zhi-skills.ts` 的别君交牌处理器改用 `pendingCtx`，
  删掉 1 处 `pending.context as Record` 读取；键名 `liwan_biejun_ownerIndex` 已是登记字段，
  无键改名、未改 `RESUME_VERSION`。验证：`tsc` 通过；基线 5 项通过；目标检查
  `_checks-skills-20 _checks-spec-optional-28` 通过；`check:selfplay:fast` 20 局 0 失败、
  7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致
  （3v3 warm 598 / cool 213、pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第五十批迁移（SP孙权 / SP吕蒙窄读取）：`sunquan-sp-skills.ts` 新增并登记 2 个契约字段：
  制衡 `sunquan_sp_zhiheng_pickCount`、克己 `lvmeng_sp_keji_pickCount`；制衡选牌与克己选牌
  2 个处理器改用 `skillPendingCtx`，删掉 2 处 `pending.context as Record` 读取，旧键
  `zhihengCount` / `kejiCount` 改名；本批无兼容别名、无旧键外部引用。上下文键改名同步把
  `RESUME_VERSION` 从 55 升到 56。验证：`tsc` 通过；基线 5 项通过；目标检查
  `_checks-sunquan-sp _checks-skills-4b` 通过；`check:selfplay:fast` 20 局 0 失败、
  7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致
  （3v3 warm 598 / cool 213、pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第五十一批迁移（张嶷 / 马伦 / 王濬窄读取）：`zhangni-skills.ts` 新增并登记 9 个契约字段：
  捐往 `zhangni_juanwang_loserCardId` / `_winnerIndex` / `_opponentIndex`，辩眉
  `malun_bianmei_opponentIndex` / `_opponentCardId`，踏浪 `wangjun_talang_skipAction` /
  `_rounds`，乘流 `wangjun_chengliu_lostIndices` / `_rounds`；捐往代价、辩眉选项、踏浪确认、
  踏浪选目标、乘流选目标 5 个处理器改用 `skillPendingCtx`，删掉 5 处 `pending.context as Record`
  读取，旧键全部改名；`ai-skill-option.ts` 的辩眉 AI 读取同步改为 `malun_bianmei_opponentCardId`，
  `_checks-ai.ts` 夹具同步改名；本批无兼容别名、无旧键外部引用。上下文键改名同步把
  `RESUME_VERSION` 从 56 升到 57。验证：`tsc` 通过；基线 5 项通过；目标检查
  `_checks-zhangni _checks-ai _checks-phase-limit-95` 通过；`check:selfplay:fast` 20 局 0 失败、
  7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致
  （3v3 warm 598 / cool 213、pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第五十二批迁移（界甘宁 / 谋陆逊 / 刘琦 / 款塞窄读取）：`ganning-jie-skills.ts`
  奇袭选牌改用 `skillPendingCtx` 读取公共 `count`；`luxun-mou-skills.ts` 诱进选目标改用
  `skillPendingCtx` 读取公共 `candidateIndices`；`liuqi-skills.ts` 问计选目标与交牌 2 个处理器
  改用 `skillPendingCtx`，补充登记已有键 `liuqi_wenji_owner`；`responses/slash.ts` 款塞交牌改用
  `pendingCtx` 读取已登记键 `qianzhao_kuansai_ownerIndex`；共删掉 5 处裸 cast，无键改名、
  未改 `RESUME_VERSION`。验证：`tsc` 通过；基线 5 项通过；目标检查
  `_checks-xingganning _checks-luxun-mou _checks-liuqi _checks-engine-rules` 通过；
  `check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；
  `check:regression` 6 局结果一致（3v3 warm 598 / cool 213、pair cool 118 / cool 93、
  ddz warm 247 / warm 83）。
  第五十三批迁移（谋郭嘉 / 界赵云 / 界关羽 / 谋马超 / 鸱张窄读取）：新增并登记
  `guojia_mou_tiandu_trick`、`zhaoyun_jie_jiezhan_activeIndex`、`guanyu_jie_yijue_ownerIndex`、
  `machao_mou_tieqi_ownerIndex` 4 个契约字段；天妒选目标、竭战确认、义绝展示、铁骑展示与
  获得选牌、鸱张判定共 8 处裸 cast / 旧键读取改用 `skillPendingCtx` / `pendingCtx`，旧键
  `tianduTrick` / `jiezhanActiveIndex` / `tieqiOwnerIndex` 改名，`respond.ts` 天妒选目标写入同步
  改名；`checks/data/ctx-shared.txt` 移除已不再使用的旧键 `tianduTrick`（白名单 151→150）；
  鸱张判定对旧协议兜底键 `cardId` 采用 `Reflect.get`，不新增未登记共享键；本批无兼容别名、
  无旧键外部引用。上下文键改名同步把 `RESUME_VERSION` 从 57 升到 58。验证：`tsc` 通过；
  基线 5 项通过；目标检查 `_checks-guojia-mou _checks-zhaoyun-jie _checks-engine-rules
  _checks-brawl-state _checks-brawl-phase _checks-skills-2b _checks-spec-optional-23` 通过；
  `check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；
  `check:regression` 6 局结果一致（3v3 warm 598 / cool 213、pair cool 118 / cool 93、
  ddz warm 247 / warm 83）。
  第五十四批迁移（队列查重与 AI 兜底日志的裸 cast 清理）：`brawl-damage-skills.ts` /
  `brawl-phase-skills.ts` / `dongzhao-skills.ts` / `liuqi-skills.ts` / `lvdai-zhugeshan-skills.ts` /
  `xuhuang-sp-skills.ts` 的 7 处 `pendingResponseQueue.some(... p.context as Record ...)` 改用
  `p.context?.skillId` 直接比较，`ai-sim.ts` 的 2 处响应兜底日志去掉 `context as Record` 强转；
  共删掉 9 处裸 cast，无键改名、未改 `RESUME_VERSION`。验证：`tsc` 通过；基线 5 项通过；
  目标检查 `_checks-xuhuang-sp _checks-dongzhao _checks-brawl-phase _checks-brawl-damage
  _checks-liuqi _checks-ai _checks-brawl-active _checks-brawl-card _checks-brawl-state` 通过；
  `check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；
  `check:regression` 6 局结果一致（3v3 warm 598 / cool 213、pair cool 118 / cool 93、
  ddz warm 247 / warm 83）。
  第五十五批迁移（响应链目标下标窄读取）：`responses/control.ts` / `responses/direct-damage.ts` /
  `responses/slash.ts` / `responses/support.ts` 的 `pending.context?.targetIndex as number | undefined`
  改用 `pendingCtx(pending).targetIndex`，`chenlin-skills.ts` 同步；`brawl-damage-skills.ts` 的陈珪
  毕谦队列查重与 `zaozhi-skills.ts` 的造诣询问队列查重去掉 `Record` 强转；共删掉 7 处裸 cast，
  无键改名、未改 `RESUME_VERSION`。验证：`tsc` 通过；基线 5 项通过；目标检查
  `_checks-engine-rules _checks-skills-2b _checks-brawl-defs _checks-brawl-damage
  _checks-spec-optional-9` 通过；`check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、
  `hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致（3v3 warm 598 / cool 213、
  pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第五十六批迁移（EX 锦囊与杂项处理器窄读取）：`ex-tricks.ts` 以逸待劳弃牌改用 `skillPendingCtx`，
  新增并登记 `ex_yiyi_dailao_owner` / `_targets` / `_pos`，登记处第二参改为字面量
  `'ex_yiyi_dailao'` 让键前缀检查识别该 EX 技能；`fangzhu.ts` / `guanlu-skills.ts` /
  `huatuo-jie-skills.ts` / `pick-card-ask.ts` / `skill-asks.ts` 的裸 cast 改用 `pendingCtx`；
  `huatuo-jie-skills.ts` 的旧键 `pujiOwnerIndex` 改名为 `huatuo_jie_puji_ownerIndex` 并登记，
  本批共删掉 6 处裸 cast。上下文键改名同步把 `RESUME_VERSION` 从 58 升到 59。验证：`tsc` 通过；
  基线 5 项通过；`map:ctx --write` 后 context 字段 1378 个、以技能 id 开头 1228、白名单 150、
  待还 0；目标检查 `_checks-ex-tricks _checks-guanlu _checks-guanping-jie _checks-skills-1
  _checks-spec-optional-11 _checks-engine-rules _checks-brawl-phase _checks-brawl-card` 通过；
  `check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；
  `check:regression` 6 局结果一致（3v3 warm 598 / cool 213、pair cool 118 / cool 93、
  ddz warm 247 / warm 83）。
  第五十七批迁移（费诗 / SP 关平 / 界颜良文丑窄读取）：`feishi-skills.ts` 攒和、按祚 2 个选目标
  处理器改用 `pendingCtx`；`guanping-sp-skills.ts` 龙吟确认与弃牌选牌 2 个处理器改用 `pendingCtx`，
  补充登记已有键 `guanping_sp_longyin_red` / `_color` / `_userIndex`；`respond-confirm-cases.ts`
  双雄弃牌改用 `pendingCtx`，补充登记已有键 `yanliang_shuangxiong_skipAction`；共删掉 5 处裸 cast，
  无键改名、未改 `RESUME_VERSION`。验证：`tsc` 通过；基线 5 项通过；目标检查 `_checks-engine-rules
  _checks-feishi _checks-b22 _checks-zero-assert _checks-spec-optional-19` 通过；
  `check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；
  `check:regression` 6 局结果一致（3v3 warm 598 / cool 213、pair cool 118 / cool 93、
  ddz warm 247 / warm 83）。
  第五十八批迁移（徐母 / 枣祗 / 廖化 / 伏诛窄读取）：`xumu-skills.ts` 嚣獚、舌耕、严教 3 个选目标
  处理器改用 `pendingCtx`；`zaozhi-skills.ts` 伺攻翻倍改用 `pendingCtx`，旧键 `huojunOwnerIndex`
  改名为 `huojun_sigong_double_ownerIndex`；`brawl-phase-skills.ts` 伏诛确认改用 `pendingCtx`；
  `liaohua-skills.ts` 伏枥决斗与 2 处自执行上下文去掉 `Record` 强转，新增并登记
  `liaohua_dangxian_order` / `liaohua_fuxi_phase` / `_owner` / `_duel_src` / `_duel_tgt` 以及
  `huojun_sigong_double_ownerIndex`；本批共清理 8 处裸 cast。上下文键改名同步把 `RESUME_VERSION`
  从 59 升到 60。验证：`tsc` 通过；基线 5 项通过；`map:ctx --write` 后 context 字段 1388 个、
  以技能 id 开头 1238、白名单 150、待还 0；目标检查 `_checks-engine-rules _checks-xumu
  _checks-brawl-defs _checks-brawl-phase _checks-brawl-card _checks-brawl-hand` 通过；
  `check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；
  `check:regression` 6 局结果一致（3v3 warm 598 / cool 213、pair cool 118 / cool 93、
  ddz warm 247 / warm 83）。
  第五十九批迁移（SP徐晃 / 李傕郭汜 / 曹彰窄读取）：`xuhuang-sp-skills.ts` 长驱选牌、长驱选边、
  凶算选目标、凶算选杀、将驰选目标共 9 处裸 cast 改用 `pendingCtx`；旧键 `changquOwnerIndex` /
  `changquCardId` / `xiongsuanCardId` / `jiangchiFirstIndex` / `jiangchiSlashCardId` 改名为
  `xuhuang_sp_changqu_ownerIndex` / `_cardId`、`lijue_guosi_xiongsuan_cardId`、
  `caozhang_jiangchi_firstIndex` / `_slashCardId` 并登记；上下文键改名同步把 `RESUME_VERSION`
  从 60 升到 61。验证：`tsc` 通过；基线 5 项通过；`map:ctx --write` 后 context 字段 1393 个、
  以技能 id 开头 1243、白名单 150、待还 0；目标检查 `_checks-xuhuang-sp _checks-b22
  _checks-brawl-phase _checks-ai` 通过；`_checks-engine-rules` 另有一条与上下文无关的
  「SP曹髦的标记」断言失败，来自工作区随后被改动的 `src/pages/game/display-parts.tsx`（本批未触碰）。
  `check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、`hashAgg=28d0aa482f20cc9f` 不变；
  `check:regression` 6 局结果一致（3v3 warm 598 / cool 213、pair cool 118 / cool 93、
  ddz warm 247 / warm 83）。
  第六十批迁移（张布惩凶窄读取）：`brawl-card-skills.ts` 惩凶发动确认、选目标、是否弃牌确认、
  选牌弃置共 4 处裸 cast 改用 `pendingCtx`；键名均为已登记的 `zhangbu_chengxiong_x` /
  `_color` / `_target` 与公共字段 `areaOwnerIndex`，无键改名、未改 `RESUME_VERSION`。
  验证：`tsc` 通过；基线 5 项通过；目标检查 `_checks-ai _checks-brawl-active _checks-brawl-card
  _checks-brawl-state` 通过；`check:selfplay:fast` 20 局 0 失败、7 次既有拒绝、
  `hashAgg=28d0aa482f20cc9f` 不变；`check:regression` 6 局结果一致（3v3 warm 598 / cool 213、
  pair cool 118 / cool 93、ddz warm 247 / warm 83）。
  第六十一批迁移（董昭 / 响应入口窄读取）：`dongzhao-skills.ts` 瞒天取牌、交牌、迎驾确认、
  迎驾弃牌、迎驾选目标 5 处裸 cast 改用 `pendingCtx`（迎驾确认里未使用的上下文变量直接删除）；
  `respond.ts` 的响应提示改用 `pendingCtx(pending).skillId`；共清理 6 处裸 cast，键名均已登记，
  无键改名、未改 `RESUME_VERSION`。验证：`tsc` 通过；基线 5 项通过；目标检查 `_checks-dongzhao
  _checks-skills-20 _checks-brawl-card _checks-brawl-state` 通过；`_checks-engine-rules` 的
  「SP曹髦的标记」与 `_checks-core` 的「完杀」断言失败来自工作区其它未提交改动（本批未触碰）。
  本批验证期间工作区其它文件（含 `generals.ts` / `dying.ts` / `judge.ts` 等）被继续修改，
  `check:selfplay:fast` 变为 20 局 10:10、最大 362 步、7 次既有拒绝、`hashAgg=baf5d7844a7aadee`；
  `check:regression` 变为 3v3 warm 365 / cool 213、pair warm 121 / cool 93、ddz warm 249 / warm 83。
  第六十二批迁移（乱斗手牌族窄读取）：`brawl-hand-skills.ts` 的问卦交牌 / 选放牌、
  SP朱治奉贽、仓慈抑挫、董和抑盈与抚恤共 12 处裸 cast 改用 `pendingCtx`；读取的
  `xushi_*` / `zhuzhi_sp_fengzhi_*` / `cangci_yicuo_*` / `donghe_yiying_*` / `donghe_fuxu_*`
  键均已登记，无键改名、未改 `RESUME_VERSION`。验证：`tsc` 通过；基线 5 项通过；目标检查
  `_checks-ai _checks-brawl-defs _checks-brawl-card _checks-brawl-hand _checks-brawl-state` 通过；
  `check:selfplay:fast` 20 局 10:10、最大 362 步、7 次既有拒绝、`hashAgg=baf5d7844a7aadee`
  与第六十一批一致；`check:regression` 6 局结果为 3v3 warm 365 / cool 213、pair warm 121 /
  cool 93、ddz warm 249 / warm 83，与第六十一批一致。
  第六十三批迁移（吕岱 / SP公孙瓒 / 诸葛尚窄读取）：`lvdai-zhugeshan-skills.ts` 勤国选择、
  趫猛队列查重与确认、驰阵后续确认共 4 处裸 cast 改用 `pendingCtx`；旧键 `qinguoChanged` 改名
  `lvdai_qinguo_changed`，`qiaomengOwnerIndex` / `qiaomengCardId` 改名
  `gongsunzan_sp_qiaomeng_ownerIndex` / `_cardId`，驰阵上下文 `chizhenOwnerIndex` /
  `chizhenUsedMode` / `chizhenUsedName` 改名 `zhugeshan_chizhen_ownerIndex` / `_usedMode` /
  `_usedName`（虚拟牌上的 `chizhenOwnerIndex` 元数据保留不动）；上下文键改名同步把
  `RESUME_VERSION` 从 61 升到 62。验证：`tsc` 通过；基线 5 项通过；`map:ctx --write` 后
  context 字段 1399 个、以技能 id 开头 1249、白名单 150、待还 0；目标检查
  `_checks-brawl-defs _checks-brawl-active _checks-brawl-card _checks-brawl-damage
  _checks-brawl-state` 通过；`check:selfplay:fast` 20 局 10:10、最大 362 步、7 次既有拒绝、
  `hashAgg=baf5d7844a7aadee` 与上一批一致；`check:regression` 6 局结果为 3v3 warm 365 /
  cool 213、pair warm 121 / cool 93、ddz warm 249 / warm 83，与上一批一致。

## 后续阶段（动契约前先满足这些前提）

- **`PendingContext` 类型化**：第一批试点见上；后续按技能族逐个迁移到 `skillPendingCtx`，
  先跑 `npm run map:ctx` 看字段归属与存量，保留 `pendingCtx()` 兼容入口，并让 `_context-keys-check` 与 `map:ctx` 的差量归零。
- **`SkillSpec` 收敛**：以 `generals.ts` 技能文本为权威，先固定 `_skill-id-check` / `_variant-check` /
  `_skill-map-check` 三条基线，再按技能包迁移登记方式；一次只迁一类挂法，不同时改技能判定。
- **巨型函数拆分**：只做纯搬迁。按现有 `// ──` 分段或注册表切，不改分支顺序和技能实现；每拆一片用
  同一批种子跑 `npm run check:selfplay:fast`，要求 `hashAgg` 不变，再跑 `npm run check:regression`。
  单文件控制在约 3000 行以内，不做「顺手重构」。

## 相关文档

- [接手成本：第二轮的「四类硬成本」逐条落地](./2026-12-11-onboarding-cost-fixes.md)
- [触发器模型](../../design/arch-trigger-model.md)
- [待响应上下文口径](../../design/data-pending-context.md)

  第六十四批迁移（蔡文姬 / 吴懿窄读取）：`judge.ts` 悲歌弃牌读取改用 `pendingCtx`，
  `applyBeigeSuitEffects` 参数与 `beigeCtx` 改为 `PendingContext`，登记 `caiwenji_jie_beige_suit`；
  `wuyi-skills.ts` 识变读取改用 `pendingCtx`，旧键 `pibuCardId` / `pibuTargetIndices` 改名
  `wuyi_shibian_cardId` / `wuyi_shibian_targetIndices` 并登记；`RESUME_VERSION` 62→63。
  验证：`tsc` 通过；`_context-keys-check` / `naming-origin` / `doc-links` / `skill-packages` 通过；
  目标检查 `_checks-wuyi _checks-pick-duplicate _checks-brawl-defs` 通过；`map:ctx --write` 后
  context 字段 1413 个、以技能 id 开头 1264、白名单 149、待还 0；`check:selfplay:fast` 20 局
  0 失败、0 拒绝、最大 330 步、`hashAgg=0fc9d75d11455fba`（工作区 01:13 之前的外部改动已改变基线，
  20 局 winner 均为 `undefined`）；`check:regression` 退出 0（3v3 warm 220 / cool 217 均无胜方、
  pair cool 283 / cool 132、ddz 地主无胜方 70 / 农民 warm 68）。`skill-map` 与 `_checks-engine-rules`
  的失败（`coop-new-skills.ts` / `weiyan-skills.ts` 的 `afterDamageSettled` order 冲突、锚点表不一致、
  转换技形态映射、斗地主归属、SP曹髦标记）均来自工作区其它未提交改动，本批未触碰。

  第六十五批迁移（阮籍窄读取）：`ruanji-skills.ts` 同醉与咏怀共 8 处裸写/裸读改用 `pendingCtx`
  （删除本地 `ctxOf` helper 与两处 autoExecute 的 `Record` 强转）；旧键 `ruanjiTongzuiCardId` /
  `ruanjiTongzuiCardName` / `ruanjiTongzuiUserIndex` / `ruanjiTongzuiRuanjiIndex` / `ruanjiTongzuiExtra`
  改名 `ruanji_tongzui_cardId` / `_cardName` / `_userIndex` / `_ruanjiIndex` / `_extra`，
  `ruanjiYonghuaiOwner` / `ruanjiYonghuaiCardId` / `ruanjiYonghuaiCardName` / `ruanjiYonghuaiAoe`
  改名 `ruanji_yonghuai_owner` / `_cardId` / `_cardName` / `_aoe`；`ruanjiYonghuaiTargetName` 无读取方，
  按 `_context-keys-check` 要求删除声明与写点；`RESUME_VERSION` 63→64。验证：`tsc` 通过；
  `_context-keys-check` / `naming-origin` / `doc-links` / `skill-packages` 通过；目标检查
  `_checks-ruanji _checks-brawl-defs` 通过（`_checks-ai` 的 `keep_aggro` 断言失败来自外部改动）；
  `map:ctx --write` 后 context 字段 1422 个、以技能 id 开头 1273、白名单 149、待还 0；
  `check:selfplay:fast` 20 局 0 失败、0 拒绝、最大 330 步、`hashAgg=0fc9d75d11455fba` 与第六十四批一致；
  `check:regression` 结果与第六十四批一致（3v3 无胜方 220/217、pair cool 283 / cool 132、ddz 无胜方 70 / warm 68）。

  第六十六批迁移（族王明山 / 族王昶窄读取）：`wang-yang-zu-skills.ts` 剩墨选目标、开济选目标
  2 处裸读改用 `pendingCtx`（删除本地 `ctxOf` helper）；旧键 `shengmoCardId` / `kaijiCardId`
  改名 `wangmingshan_zu_shengmo_cardId` / `wangchang_zu_kaiji_cardId` 并登记；
  `RESUME_VERSION` 64→65。验证：`tsc` 通过；`_context-keys-check` / `naming-origin` /
  `doc-links` / `skill-packages` 通过；`_checks-brawl-defs` 通过；`map:ctx --write` 后
  context 字段 1424 个、以技能 id 开头 1275、白名单 149、待还 0；`check:selfplay:fast` 20 局
  0 失败、0 拒绝、最大 330 步、`hashAgg=0fc9d75d11455fba` 与第六十五批一致；`check:regression`
  结果与第六十五批一致（3v3 220/217 无胜方、pair cool 283 / cool 132、ddz 70 无胜方 / warm 68）。
  `_checks-brawl-active` 的「剩墨：出牌阶段可获得本回合弃牌堆一张牌」「捐生」、`_checks-brawl-phase`
  的「承望：阴」与 `_checks-brawl-state` 的「豪义」失败均来自工作区外部对弃牌堆记录的改动，本批未触碰。

  第六十七批迁移（杨奉窄读取）：`yangfeng-skills.ts` 威命选目标读取 `candidateIndices`
  由 `pending.context?.candidateIndices` 裸读改为 `skillPendingCtx(pending, WEIMING_TARGET)`；
  键均为通用字段，无键改名、未改 `RESUME_VERSION`。验证：`tsc` 通过；`_context-keys-check` /
  `naming-origin` / `doc-links` / `skill-packages` 通过；目标检查 `_checks-yangfeng
  _checks-brawl-defs` 通过；`map:ctx --write` 后 context 字段 1424 个、以技能 id 开头 1275、
  白名单 149、待还 0；`check:selfplay:fast` 20 局 0 失败、0 拒绝、最大 330 步、
  `hashAgg=0fc9d75d11455fba` 与上一批一致；`check:regression` 结果与上一批一致。

  第六十八批迁移（族荀爽 / 鲁肃窄读取）：`zu-xun-lu-skills.ts` 佯疾选牌、款曲选目标 / 选牌、
  暗流选目标 / 弃牌共 6 处裸读改用 `pendingCtx`（删除本地 `ctxOf` helper 与字段强转）；
  旧键 `banjiTargetIndex` / `kuquRemainItems` / `kuquTargetIndex` / `anliuOwnerIndex` /
  `anliuPicked` / `anliuPos` / `anliuX` 改名 `xunshuang_zu_banji_targetIndex`、
  `lutan_zu_kuqu_remainItems` / `_targetIndex`、`lutan_zu_anliu_ownerIndex` / `_picked` /
  `_pos` / `_x` 并登记；`RESUME_VERSION` 65→66。验证：`tsc` 通过；`_context-keys-check` /
  `naming-origin` / `doc-links` / `skill-packages` 通过；目标检查 `_checks-brawl-damage`
  `_checks-brawl-defs` 通过，`_checks-brawl-active` 仅余外部弃牌堆记录导致的「剩墨」「捐生」失败；
  `map:ctx --write` 后 context 字段 1431 个、以技能 id 开头 1282、白名单 149、待还 0；
  `check:selfplay:fast` 20 局 0 失败、0 拒绝、最大 330 步、`hashAgg=0fc9d75d11455fba` 与上一批一致；
  `check:regression` 结果与上一批一致。

  第六十九批迁移（族诸葛诞 / 族诸葛果 / 谋诸葛瑾 / 黄祖窄读取）：
  `zu-zhuge-misc-skills.ts` 矫节、抚驭、扶摇、厚德、讨州、鸱张、断鞅共 11 处裸读改用
  `pendingCtx`（删除本地 `ctxOf` helper 与字段强转）；旧键 `fuyaoCardId` / `fuyaoCardName`
  改名 `zhugeguo_zu_fuyao_cardId` / `_cardName`，`houdeUserIndex` / `houdeTargets` /
  `houdeCardId` / `houdeExtra` 改名 `zhugejin_mou_houde_userIndex` / `_targets` / `_cardId` /
  `_extra`，并登记已有前缀键 `zhugedan_zu_jiaojie_firstType` / `_remaining`、`huangzu_chizhang_use`；
  `RESUME_VERSION` 66→67。验证：`tsc` 通过；`_context-keys-check` / `naming-origin` /
  `doc-links` / `skill-packages` 通过；`_checks-brawl-defs` / `_checks-brawl-damage` 通过；
  `_checks-brawl-active` 仅余外部「剩墨」「捐生」，`_checks-brawl-phase` 仅余外部「承望：阴」，
  `_checks-brawl-state` 仅余外部「豪义」；`map:ctx --write` 后 context 字段 1440 个、
  以技能 id 开头 1291、白名单 149、待还 0；`check:selfplay:fast` 20 局 0 失败、0 拒绝、
  最大 330 步、`hashAgg=0fc9d75d11455fba` 与上一批一致；`check:regression` 结果与上一批一致。

  第七十批迁移（SP曹髦 / 界曹丕窄读取）：`caomao-sp-skills.ts` 潜龙、放逐、行殇共 4 处
  读取与队列查重改用 `pendingCtx`（删除本地 `ctxOf` helper）；键均已登记，无键改名、
  未改 `RESUME_VERSION`。验证：`tsc` 通过；`_context-keys-check` / `naming-origin` /
  `doc-links` / `skill-packages` 通过；`map:ctx --write` 后 context 字段 1440 个、以技能 id
  开头 1291、白名单 149、待还 0；`_checks-caomao-sp` 仅「弃牌堆的【闪】【桃】被移出」失败，
  来自外部弃牌堆记录改动；`check:selfplay:fast` 20 局 0 失败、0 拒绝、最大 330 步、
  `hashAgg=0fc9d75d11455fba` 与上一批一致；`check:regression` 结果与上一批一致。

  第七十一批迁移（曹婴窄读取）：`caoying-skills.ts` 凌人、行殇、队列查重共 5 处裸读改用
  `pendingCtx`（删除本地 `ctxOf` helper）；旧键 `lingrenTargetIndex` / `lingrenCardId` /
  `lingrenStep` / `lingrenGuesses` 改名 `caoying_lingren_targetIndex` / `_cardId` / `_step` /
  `_guesses` 并登记，同步 AI 读取 `ai-skill-option.ts` 两处；`RESUME_VERSION` 67→68。
  验证：`tsc` 通过；`_context-keys-check` / `naming-origin` / `doc-links` / `skill-packages`
  通过；`_checks-skills-4b` 仅「领戍②」「托孤」等外部触发/死亡断言失败；`map:ctx --write` 后
  context 字段 1444 个、以技能 id 开头 1295、白名单 149、待还 0；`check:selfplay:fast` 20 局
  0 失败、0 拒绝、最大 330 步、`hashAgg=0fc9d75d11455fba` 与上一批一致；`check:regression`
  结果与上一批一致。

  第七十二批迁移（谋吕布 / 桓阶 / 族钟会 / 陈登 / 神张辽 / 文聘窄读取）：
  `huanjie-skills.ts` 13 处 `ctxOf` 改用 `pendingCtx`（删除本地 `ctxOf` helper）；
  `damage-triggers.ts` 利驭计数、`dying.ts` 夺锐撤询问也改用 `pendingCtx`（同步清理一处
  `(p.context ?? {}) as Record`）。旧键 `liyuGainCount` / `liyuOwnerIndex` 改名
  `lvbu_mou_liyu_gainCount` / `_ownerIndex`，`jianliOwnerIndex` 改名 `huanjie_jianli_ownerIndex`，
  `qingzhengX` 改名 `huanjie_qingzheng_x`，`saojianTargetIndex` 改名
  `yangqiu_saojian_targetIndex`，`zhouxuanTargetIndex`（上下文键）改名
  `chendeng_zhouxuan_targetIndex`（`general.zhouxuanTargetIndex` 状态字段不动），
  `cuxiTargetIndex` / `cuxiOwnerIndex` 改名 `zhangliao_shen_cuxi_targetIndex` / `_ownerIndex`，
  `duoruiTargetIndex` 改名 `zhangliao_shen_duorui_targetIndex`，`shouyuTargetIndex` /
  `shouyuUserId` / `shouyuCardId` 改名 `wenpin_yushou_targetIndex` / `_userId` / `_cardId`；
  上述字段均已登记，并同步 `_checks-preselect-three.ts`、`_checks-skills-4b.ts`、
  `_checks-zhangliao-shen.ts` 的旧键引用；`RESUME_VERSION` 68→69。验证：`tsc` 通过；
  `_context-keys-check` / `naming-origin` / `doc-links` / `skill-packages` 通过；
  `map:ctx --write` 后 context 字段 1456 个、以技能 id 开头 1307、白名单 149、待还 0；
  `_checks-huanjie` / `_checks-zhangliao-shen` / `_checks-preselect-three` 通过；
  `_checks-skills-4b` 仅余外部「领戍②」「托孤」断言失败；`check:selfplay:fast` 20 局 0 失败、
  0 拒绝、最大 330 步、`hashAgg=0fc9d75d11455fba` 与上一批一致；`check:regression` 结果一致。

  第七十三批迁移（审配 / 曹爽 / SP徐敬 / 界王基 / 小乔窄读取）：`shenpei-skills.ts`、
  `caoshuang-skills.ts`、`xujing-sp-skills.ts`、`wangji-jie-skills.ts`、`xiaoqiao-skills.ts`
  改 `pendingCtx` 并删除本地 `ctxOf` / `pending.context ?? {}` 读取，`afterSelfDiscard`
  参数改 `PendingContext`；`shanzhuanTargetIndex` 改名 `caoshuang_shanzhuan_targetIndex`，
  `shangyuOwnerIndex` 改名 `xujing_sp_shangyu_ownerIndex` 并登记，同步 `_checks-core.ts`
  旧键引用；`RESUME_VERSION` 69→70。验证：`tsc` 通过；`_context-keys-check` /
  `naming-origin` / `doc-links` / `skill-packages` 通过；`map:ctx --write` 后 context
  字段 1458 个、以技能 id 开头 1309、白名单 149、待还 0；`_checks-shenpei` 通过；
  `_checks-wangji-jie` 奇制 9 项通过，进趋 3 项失败源于外部弃牌堆记录改动（检查仍按
  `discardTurn` 铺牌，实现已改读 `getCentralCards` / `centralTurn`）；`check:selfplay:fast`
  20 局 0 失败、0 拒绝、最大 330 步、`hashAgg=0fc9d75d11455fba` 与上一批一致；
  `check:regression` 结果一致。

  第七十四批迁移（SP祝融 / 刘衿刘佩 / 钟毓窄读取）：`liujinliupei-skills.ts` 8 处
  `ctxOf` 改用 `pendingCtx`（删除本地 helper）；旧键 `manhouN` / `manhouVictimIndex`
  改名 `zhurong_sp_manhou_n` / `_victimIndex`，`tanluanTurn` 改名
  `zhurong_sp_tanluan_turn`，`qixinCardId` 改名 `liujinliupei_qixin_cardId`，
  `jiesiX` / `jiesiLimit` 改名 `zhongyu_jiesi_x` / `_limit`；均登记并
  `RESUME_VERSION` 70→71。验证：`tsc` 通过；`_context-keys-check` / `naming-origin` /
  `doc-links` / `skill-packages` 通过；`_checks-phase-limit-95` 通过；`map:ctx --write`
  后 context 字段 1464 个、以技能 id 开头 1315、白名单 149、待还 0；`check:selfplay:fast`
  20 局 0 失败、0 拒绝、最大 330 步、`hashAgg=0fc9d75d11455fba` 与上一批一致；
  `check:regression` 结果一致。

  第七十五批迁移（刘繇窄读取）：`liuyao-skills.ts` 删除本地 `ctxOf`，6 处响应与
  autoExecute 的 `rawCtx` 强转改用 `pendingCtx` / `PendingContext`；旧键
  `liuyaoYepoOwnerIndex` / `liuyaoYepoOtherName` 改名 `liuyao_yepo_ownerIndex` /
  `liuyao_yepo_otherName`，`liuyaoXiajuOwner` / `liuyaoXiajuHeal` / `liuyaoXiajuSign` /
  `liuyaoXiajuCardId` 改名 `liuyao_xiaju_ownerIndex` / `_healIndex` / `_sign` / `_cardId`，
  删除无读取方的 `liuyaoXiajuDmg` 写入（卡牌状态字段 `card.liuyaoYepoOwnerIndex` 不动）；
  `RESUME_VERSION` 71→72。验证：`tsc` 通过；`_context-keys-check` / `naming-origin` /
  `doc-links` / `skill-packages` 通过；`_checks-liuyao` 通过；`map:ctx --write` 后 context
  字段 1470 个、以技能 id 开头 1321、白名单 149、待还 0；`check:selfplay:fast` 20 局
  0 失败、0 拒绝、最大 330 步、`hashAgg=0fc9d75d11455fba` 与上一批一致；
  `check:regression` 结果一致。

  第七十六批迁移（志孙权 / 李婉 / SP陈群 / 势陈群窄读取）：`sunquan-zhi-skills.ts`
  删除本地 `ctxOf`，6 处响应改用 `pendingCtx`；`biejunAttackerIndex` / `biejunCardId` /
  `biejunResumeOpts` 改名 `liwan_biejun_attackerIndex` / `_cardId` / `_resumeOpts`
  （类型 `DamageOpts`）并登记；`RESUME_VERSION` 72→73。验证：`tsc` 通过；
  `_context-keys-check` / `naming-origin` / `doc-links` / `skill-packages` 通过；
  `_checks-sunquan-zhi` 通过；`map:ctx --write` 后 context 字段 1473 个、以技能 id
  开头 1324、白名单 149、待还 0；`check:selfplay:fast` 20 局 0 失败、0 拒绝、
  最大 330 步、`hashAgg=0fc9d75d11455fba` 与上一批一致；`check:regression` 结果一致。

  第七十七批迁移（王元姬窄读取）：`wangyuanji-skills.ts` 删除本地 `ctxOf`，5 处
  响应改用 `pendingCtx`，`resumeAfterChain` 参数改 `PendingContext`；旧键
  `shiyuOwnerIndex` / `shiyuVictimIndex` / `shiyuCorrect` / `shiyuWrong` /
  `shiyuGained` / `shiyuBlindIds` 改名 `wangyuanji_shiyu_ownerIndex` / `_victimIndex` /
  `_correct` / `_wrong` / `_gained` / `_blindIds` 并登记（`general.shiyuOwnerIndex`
  状态字段不动）；`RESUME_VERSION` 73→74。验证：`tsc` 通过；`_context-keys-check` /
  `naming-origin` / `doc-links` / `skill-packages` 通过；`_checks-skills-18` 通过；
  `map:ctx --write` 后 context 字段 1479 个、以技能 id 开头 1330、白名单 149、待还 0；
  `check:selfplay:fast` 20 局 0 失败、0 拒绝、最大 330 步、`hashAgg=0fc9d75d11455fba`
  与上一批一致；`check:regression` 结果一致。

  第七十八批迁移（星张郃 / 星张辽 / 许靖窄读取）：`zhanghe-xing-skills.ts` 删除本地
  `ctxOf`，7 处响应改用 `pendingCtx`；旧键 `bomingX` 改名 `xujing_boming_x` 并登记；
  `RESUME_VERSION` 74→75。验证：`tsc` 通过；`_context-keys-check` / `naming-origin` /
  `doc-links` / `skill-packages` 通过；`map:ctx --write` 后 context 字段 1480 个、
  以技能 id 开头 1331、白名单 149、待还 0；`_checks-skills-4` 的 7 项失败均为外部
  弃牌堆相关断言（雄进 / 金烬 / 落英 / 品第），本批涉及的博名等断言通过；
  `check:selfplay:fast` 20 局 0 失败、0 拒绝、最大 330 步、`hashAgg=0fc9d75d11455fba`
  与上一批一致；`check:regression` 结果一致。

  第七十九批迁移（王凌 / 辛宪英窄读取）：`wangling-xinxianying-skills.ts` 诫节响应
  的 `(pending as { context?: ... }).context ?? {}` 改用 `pendingCtx`，登记已有键
  `xinxianying_jieji_target` / `_owner`；无键改名、未改 `RESUME_VERSION`。验证：
  `tsc` 通过；`_context-keys-check` / `naming-origin` / `doc-links` / `skill-packages`
  通过；`_checks-brawl-1221` 通过；`map:ctx --write` 后 context 字段 1482 个、以技能 id
  开头 1333、白名单 149、待还 0；`check:selfplay:fast` 20 局 0 失败、0 拒绝、最大 330 步、
  `hashAgg=0fc9d75d11455fba` 与上一批一致；`check:regression` 结果一致。

  第八十批迁移（族王允 / 闪孙坚窄读取）：`wangyun-zu-skills.ts` 删除本地 `ctxOf`，
  10 处响应与 autoExecute 的裸 `context` 读取改用 `pendingCtx`；旧键 `mingjieTargetIndex` /
  `mingjieCardId` 改名 `wangyun_zu_mingjie_targetIndex` / `_cardId`，`pingtaoOwnerIndex`
  改名 `sunjian_shan_pingtao_ownerIndex` 并登记，同步 `ai-skill-option.ts` 与
  `_checks-ai.ts`（`general.mingjieTargetIndex` 状态字段不动）；`RESUME_VERSION` 75→76。
  验证：`tsc` 通过；`_context-keys-check` / `naming-origin` / `doc-links` / `skill-packages`
  通过；`_checks-brawl-1221`、`_checks-spec-optional-24` / `_checks-spec-optional-49` 通过；
  `_checks-skills-25` 仅余「邀名：换一个回合恢复可问」外部失败；`map:ctx --write` 后
  context 字段 1485 个、以技能 id 开头 1336、白名单 149、待还 0；`check:selfplay:fast`
  20 局 0 失败、0 拒绝、最大 330 步、`hashAgg=0fc9d75d11455fba` 与上一批一致；
  `check:regression` 结果一致。

  第八十一批迁移（乱斗池队列查重窄读取）：`brawl-active-skills.ts` / `brawl-card-skills.ts` /
  `brawl-damage-skills.ts` / `brawl-hand-skills.ts` / `brawl-phase-skills.ts` 共 12 处
  `(p.context ?? {}) as Record` 队列查重改用 `pendingCtx(p)`；键均已登记，无键改名、
  未改 `RESUME_VERSION`。验证：`tsc` 通过；`_context-keys-check` / `naming-origin` /
  `doc-links` / `skill-packages` 通过；`map:ctx --write` 后 context 字段 1485 个、以技能 id
  开头 1336、白名单 149、待还 0；`_checks-brawl-card` / `_checks-brawl-damage` /
  `_checks-brawl-hand` 通过，`_checks-brawl-active` 仅余外部「剩墨」「捐生」，
  `_checks-brawl-phase` 仅余外部「承望：阴」；`check:selfplay:fast` 20 局 0 失败、
  0 拒绝、最大 330 步、`hashAgg=0fc9d75d11455fba` 与上一批一致；`check:regression` 结果一致。

  第八十二批迁移（引擎层独断 / invariant 窄读取）：`turn-duduan.ts` 删除本地 `ctxOf`，
  响应改用 `pendingCtx`；旧键 `duduanSkip` 改名 `lusu_mou_duduan_skip` 并登记；
  `invariant-monitor.ts` 的 `(p.context ?? {}) as Record` 改为只读类型化的
  `p.context as PendingContext | undefined`（检查函数不补写空 context）；
  `RESUME_VERSION` 76→77。验证：`tsc` 通过；`_context-keys-check` / `naming-origin` /
  `doc-links` / `skill-packages` 通过；`_checks-invariants` 通过；`_checks-skills-20`
  的独断相关断言通过，仅余外部「应援」3 项失败；`map:ctx --write` 后 context 字段
  1486 个、以技能 id 开头 1337、白名单 149、待还 0；`check:selfplay:fast` 20 局
  0 失败、0 拒绝、最大 330 步、`hashAgg=0fc9d75d11455fba` 与上一批一致；
  `check:regression` 结果一致。

  第八十三批迁移（协力 / 藏拙窄读取）：`coop-new-skills.ts` 8 处
  `pending.context ?? {}` 改用 `pendingCtx(pending)`；`skill-wiring.ts` 的散谣与
  藏拙响应改用 `pendingCtx(pending)`，旧键 `cangzhuoMax` 改名
  `wolong_jie_cangzhuo_max` 并登记，同步 `wangyun-zu-skills.ts` 的写入；
  `RESUME_VERSION` 77→78。验证：`tsc` 通过；`_context-keys-check` / `naming-origin` /
  `doc-links` / `skill-packages` 通过；`_checks-coop-new-generals`、`_checks-skills-26`
  通过；`map:ctx --write` 后 context 字段 1487 个、以技能 id 开头 1338、白名单 149、
  待还 0；`check:selfplay:fast` 20 局 0 失败、0 拒绝、最大 330 步、
  `hashAgg=0fc9d75d11455fba` 与上一批一致；`check:regression` 结果一致。

  第八十四批迁移（AI 层窄读取）：`local-ai.ts` 推演入口的
  `(queue[0]?.context ?? {}) as { damageAmount?: unknown }` 改为只读
  `queue[0]?.context as PendingContext | undefined`；`ai-sim.ts` 兜底日志的
  `pending.context` 同样按 `PendingContext | undefined` 读取；无键改名、未改
  `RESUME_VERSION`。验证：`tsc` 通过；`_context-keys-check` / `naming-origin` /
  `doc-links` / `skill-packages` 通过；`map:ctx --write` 后 context 字段 1487 个、
  以技能 id 开头 1338、白名单 149、待还 0；`_checks-ai` 仅余外部 `keep_aggro`
  断言失败；`check:selfplay:fast` 20 局 0 失败、0 拒绝、最大 330 步、
  `hashAgg=0fc9d75d11455fba` 与上一批一致；`check:regression` 步数一致（220 / 217 /
  283 / 132 / 70 / 68），胜方因工作区 `local-ai.ts` 另含的未提交 AI 行为改动
  （同阵营 playerId 路由、SKILL_SCORE 等）变为 warm / cool / cool / cool / cool / warm。
  全引擎扫描已无 `ctxOf`、`pending.context ?? {}`、`(p.context ?? {}) as`、
  `context as Record` 裸读取。

  第八十五批收尾（清理两项遗留检查断言的夹具偏差）：`_checks-skills-20.ts` 的应援夹具
  直接向 `state.discard` 放牌后调用 `triggerUseCardResolvedHooks`，未按当前中央区语义
  标记 `centralTurn`，导致实现侧 `getCentralCards(state)` 判定牌不在中央区；夹具补
  `markCentralCard(s, c)`。`_checks-ai.ts` 的 `keep_aggro` 断言把弃牌语境设为
  `reachable: false`，命中 `discardContextDelta` 对不可及【杀】的 −10，使 +10/−8
  无法翻转「杀 vs 闪」次序；夹具改为 `reachable: true`（可及敌人场景），保留原定
  「不开时闪更该留、开了后杀更该留」断言。未改动任何引擎实现、无键改名、未改
  `RESUME_VERSION`。验证：`tsc` 通过；`_context-keys-check` / `naming-origin` /
  `doc-links` / `skill-packages` 通过；`_checks-ai` 与 `_checks-skills-20` 均全部通过；
  `map:ctx --write` 后 context 字段 1487 个、以技能 id 开头 1338、白名单 149、待还 0；
  `check:selfplay:fast` 20 局 0 失败、0 拒绝、最大 330 步、`hashAgg=b850cb55a45d982b`
  （工作区外部 `selfplay-loop.ts` 在上一批之后有未提交改动，基线从 `0fc9d75d11455fba`
  变为新值）；`check:regression` 步数 220 / 217 / 283 / 132 / 70 / 68，胜方
  warm / cool / cool / cool / cool / warm。

  第八十六批收尾（全量检查清账 + 选牌询问 / 导入卫生 / repo 基线）：`yangfeng-skills.ts`
  血途失败阳弃牌改为目标自选（`yangfeng_xuetu_discard`），`coop-new-skills.ts`
  暝眩交牌（`yangwan_mou_mingxuan_give`）与陷仇弃牌（`yangwan_mou_xianchou_discard`）
  改为对应角色自选，`pending-context.ts` 新增 4 个带技能前缀键；`respond-confirm.ts`
  过河拆桥三处弃牌补 `markCentralCard`，`respond-target-pick.ts` 纵玄改用
  `getCentralCards(state)`；`conversion-skill.ts` 补 3 个转换技 reader。导入卫生方面：
  `card-used-hooks.ts` 透传 state / conversionOutput，`zhaoyun-mou-skills.ts` 注册
  card-played hook 与 `registerSlashUseConversion`，`legal-gates.ts` 新增
  `SlashUseConversion` 注册表，`card-play.ts` / `respond-tail.ts` 去掉对技能包直连；
  `damage-triggers.ts` 提取役魂 / 精舟 helper 并把 SP程昱【贲育】迁到 `shefu.ts`
  `afterDamageSettled` order 90 锚点；`_import-guard-check.ts` 基线下调
  card-play 93→90、skill-resolve 36→35。大量引擎/技能检查夹具按中央区语义补
  `markCentralCard`、调整阵亡主公夹具、补牌堆牌与 fx 断言；`skill-spec.tsv` 同步
  4 条漂移条款并补可选 / 选项条款；`skill-text-baseline.json` 接受变更与新增技能；
  `_images-check.ts` 登记待实装原画并原画目录转 webp / 去重；`GamePage.css` 等
  裸色值、字号、时长改走 token；`CHANGELOG.md` 既有重复编号改 F-900～F-903 并
  补归因 / 修复前现象，本批新增台账 F-904。验证：`tsc --noEmit` 通过；全量
  289 项检查并行重跑仅 `_skill-map-check` 报漂移，`npm run map:anchors` 后复跑通过；
  `_checks-coop-new-generals` / `_checks-yangfeng` 在上下文键改名后通过；
  `map:ctx --write` 后 context 字段 1491、技能前缀 1342、白名单 149、待还 0；
  `npm run check -- _context-keys-check naming-origin doc-links skill-packages skill-map`
  5 项通过；`check:selfplay:fast` 20 局 0 失败 0 拒绝 maxSteps=330
  `hashAgg=b850cb55a45d982b`；`check:regression` 退出 0，步数 220 / 217 / 283 /
  132 / 70 / 68，胜方 warm / cool / cool / cool / cool / warm。

  第八十七批（巨型函数拆分：card-play 锦囊段纯搬迁）：把 `card-play.ts` 第 2544～3249 行
  的「锦囊牌」分段（`maybeHaoshiGuard` / `maybeSheyanDefer` / `resumeSheyan*` / `resolveTrick*` /
  `startBinglin` / `binglinStep` / `binglinResume` 等，约 700 行）原样搬到
  `card-play-tricks.ts` 末尾；`card-play.ts` 3265→2564 行，`card-play-tricks.ts` 829→1537 行。
  `card-play.ts` 保留全部搬迁符号的 re-export（含 `TrickCaseArgs` 与 `startBinglin` /
  `binglinStep` / `binglinResume`），内部对 `maybeHaoshiGuard` 的调用改为从
  `card-play-tricks` 导入；`card-play-tricks.ts` 补 type `TrickEffectExtra` 导入，并从
  `./card-play` 导入列表移除本模块已定义的符号。未改任何分支顺序、常量、日志或技能实现。
  验证：`tsc --noEmit` 通过；`_import-guard-check`、`_checks-engine-rules`、`_checks-ex-tricks`、
  5 项基线检查通过；`check:selfplay:fast` 20 局 0 失败 0 拒绝 maxSteps=330
  `hashAgg=b850cb55a45d982b` 与上一批一致；`check:regression` 步数 220 / 217 / 283 / 132 / 70 / 68，
  胜方 warm / cool / cool / cool / cool / warm 与上一批一致。全量 289 项复跑因工具超时停在
  275/289，已出现的 `_checks-ai-b`「锦囊多副本颜色」3 项失败来自工作区其它未提交 AI 改动，
  本批未触碰 AI 文件。台账新增 F-905。

  第八十八批（巨型函数拆分：respond 响应子阶段纯搬迁）：从 `respond.ts` 第 239～1262 行
  原样搬出 `startHongju`～`applyTianqi`（31 个导出函数 + `ConfirmCaseArgs` + `MOUYI_OPTIONS`，
  约 1024 行）到新模块 `respond-common.ts`（1046 行），`respond.ts` 3121→2103 行；原文件保留
  全部导出路径（`import` / `export` 自 `./respond-common`，并保留 `handleSkillActivateConfirm` /
  `mituOwnerOf` 导出），`handleRespondImpl` 调用点不变。未改分支顺序、常量、日志、导入副作用或
  技能实现。验证：`tsc --noEmit` 通过；`_import-guard-check` 与 5 项基线检查通过；
  `check:selfplay:fast` 拆分后 20 局 0 失败 0 拒绝 `maxSteps=388` `hashAgg=11e4721c18b9e301`，
  临时还原拆分前 `respond.ts` 在同一外部状态复跑结果完全一致（A/B 证明搬迁无行为变化；hash
  相对第八十七批的变化来自外部并行修改的 `local-ai-play*.ts` / `ai-memory.ts` / `ai-taunt.ts`）；
  `check:regression` 退出 0，步数 362 / 167 / 197 / 132 / 70 / 68，胜方 warm / cool / warm / cool /
  cool / warm（外部 AI 文件在运行期间继续修改，结果不可与上一批直接对比）。台账新增 F-906。


  第八十九批（巨型函数拆分：confirm-case 装备段纯搬迁）：从 `respond-confirm-cases.ts`
  原样搬出 7 个装备牌确认分支（`confirmCaseEquipGreenDragon`～`confirmCaseEquipKylinBowAuto`，
  171 行）到新模块 `respond-confirm-equip.ts`（186 行），`respond-confirm-cases.ts` 3049→2878 行；
  原文件以 `export * from './respond-confirm-equip'` 保持导出路径不变，调用方无需改动。
  最初按行号后半段拆出的 `respond-confirm-cases-b.ts` 命名与分组都缺少语义，已撤回改为按装备段
  语义拆分。未改分支顺序、常量、日志或技能实现。验证：`tsc --noEmit` 通过；
  `_import-guard-check` 与 5 项基线通过；外部工作区稳定状态下 `check:selfplay:fast` 20 局
  0 失败 0 拒绝 `maxSteps=388` `hashAgg=7e0dd275f3d466ee`，与搬迁前一致；`check:regression`
  退出 0，步数 309 / 217 / 197 / 132 / 70 / 68，胜方 warm / cool / warm / cool / cool / warm
  （运行期间外部修改了 `zhugeguo-skills.ts` / `ai-respond-helpers.ts` / `card-name-length.ts`）。
  台账 F-909 已同步为最终语义拆分记录。

  第九十批（巨型函数拆分：爬塔战斗回合结算段纯搬迁）：从 `roguelike-battle.ts` 原样搬出
  `countOwnRound`～`recordDeaths` 连续 12 个函数（483 行）到 `roguelike-battle-settle.ts`
  （500 行），`roguelike-battle.ts` 3440→2959 行；跨模块共用的 `drawCards` / `nameOf` /
  `finish` / `delayedTricksOn` / `isTiedDown` / `reviveResting` / `applyTurnStartRules` 补导出供新模块
  导入，原文件按名导入并保留原有导出（`settleTraces` / `settleJudgeDraw` / `settleJudgeReveal` /
  `settleIdleEnemy` / `spawnNextWave` / `recordDeaths`）。未改分支顺序、常量、日志或技能实现。
  验证：`tsc --noEmit` 通过；`_import-guard-check`、`_checks-roguelike` 与 5 项基线通过；
  `check:selfplay:fast` 拆分前后 A/B 均为 20 局 0 失败 0 拒绝 `maxSteps=549`
  `hashAgg=7b26d48d4f193088`（变化来自外部并行修改的 `wangbi-skills.ts` 等）；
  `check:regression` 在工具 10 分钟超时前完成 3v3-warm（349 步，5.3 分钟）与 3v3-cool（146 步），
  其余 4 局未跑完（外部并行修改 AI 文件使对局变慢），爬塔专项以 `_checks-roguelike` 通过为准。
  台账新增 F-914。


第九十一批（巨型函数拆分：爬塔战役配置段纯搬迁）：从 `roguelike-run.ts` 原样搬出
`NodeResolution`～`SPECIAL_CAMPAIGN_ORDER` 连续 1232 行（战役 / 特殊战役类型与配置表、
战役敌人池和战役解析辅助函数）到新模块 `roguelike-campaigns.ts`（1243 行），
`roguelike-run.ts` 3421→2193 行；新模块仅从原模块类型导入 `BattleSpec` / `RunState` / `Consumable`，
原模块按名导入调用符号并保留原有导出路径。未改分支顺序、常量、日志或技能实现。
验证：`tsc --noEmit` 通过；`_import-guard-check`、`_checks-roguelike` 与 5 项基线检查通过；
`check:selfplay:fast` 拆分前后在同一外部状态 A/B 均为 20 局 0 失败 0 拒绝 `maxSteps=401`
`hashAgg=a677a4833a218f92`（相对上一批的变化来自外部并行修改的 `card-play-tail.ts` /
`ai-policy.ts` / `ai-taunt.ts`）；`check:regression` 退出 0，步数 264 / 129 / 197 / 132 / 94 / 68，
胜方 warm / cool / warm / cool / cool / warm（运行期间外部继续修改 AI 文件）。台账新增 F-916。


第九十二批（巨型函数拆分：技能选牌 AI 纯搬迁）：从 `ai-respond-targets.ts` 原样搬出
`respondSkillPickCard` 及其注释（约 1074 行）到新模块 `ai-respond-skill-pick.ts`（1091 行），
`ai-respond-targets.ts` 3778→2704 行；新模块只保留实际使用的导入，原模块以 re-export
保留 `respondSkillPickCard` 导出。未改分支顺序、常量、日志或技能实现。
验证：`tsc --noEmit` 通过；`_import-guard-check`、5 项基线、`_checks-pick-duplicate` /
`_checks-lvbu-shen` / `_checks-zhugeliang-sp` 通过；`check:selfplay:fast` 拆分前后 A/B
均为 20 局 0 失败 0 拒绝 `maxSteps=423` `hashAgg=e9fd8aad0514c8f3`（外部并行修改 AI 文件
期间两轮仍一致）；`check:regression` 退出 0，步数 263 / 218 / 231 / 132 / 72 / 68，
胜方 warm / cool / warm / cool / cool / warm（运行期间外部继续修改 AI / 合法性文件）。台账新增 F-920。


第九十三批（巨型函数拆分：奇策 / 扩展主动技能与出牌轨迹纯搬迁）：从 `local-ai-play.ts` 原样搬出
奇策与族系列 / 乱斗扩展主动技能候选段（原第 2511～2834 行，封装为 `offerExtendedSkillCandidates(ctx)`
并传入原有 23 个局部量）到 `ai-play-skill-offers.ts`（374 行）；搬出轨迹接口与 `takePlayTrace()`
到 `ai-play-trace.ts`（186 行）；原文件 3385→2890 行并保留原导出路径。模块名避开 `-skills.ts`
技能包命名，运行 `npm run map:anchors` 刷新 `docs/design/arch-trigger-model.md` 锚点表（376 行）。
未改分支顺序、常量、日志或技能实现。验证：本批文件 `tsc` 无报错（唯一报错为外部并行
`_checks-ai-b.ts(7612,27)` 与共享类型 `xushaoJieGrants` 的 WIP 不一致）；`_import-guard-check`、
5 项基线、`_checks-ai` 与选牌相关分片通过；`check:selfplay:fast` 拆分前后 A/B 均为 20 局
0 失败 0 拒绝 `maxSteps=423` `hashAgg=e9fd8aad0514c8f3`；`check:regression` 退出 0，步数
263 / 218 / 231 / 132 / 72 / 68，胜方 warm / cool / warm / cool / cool / warm。至此除权威数据
文件 `generals.ts` 外，`client/src` 已无超过 3000 行的源文件。台账新增 F-921。


SkillSpec 收敛首批（技能登记自登记迁移，按挂法分批）：

- 伤害钩子（`registerDamageHook`）：张裕【命定】、SP关羽【义绝】、朱绩【还施】、
  族吴班【斩钉】、管亥【诱阙】五处登记从 `skill-wiring.ts` 迁回各自技能包；
  命定注册进新增的 `initZhangyuSkills`（避开 damage→dying→zhangyu 模块环），其余进包已有
  `init*Skills`；`skill-packages.ts` 调整初始化顺序，保持原注册次序
  （命定 → 义绝 → 还施 → 斩钉 → 诱阙）。
- 伤害拦截钩子（`registerDamageInterceptHook`）：陆郁生【藏心】迁入 `initBuzhiSkills`。
- 第二阶段选项（`registerSkillOption`）：志张角【众信】迁入 `zhangjiao-zhi-skills.ts`，
  谋曹仁【解围】迁入 `caoren-skills.ts`，界郭图逢纪【急攻】迁入新增的
  `guotu-jie-skills.ts`（登记进 `skill-packs-load.ts`）。
- 响应处理器（`registerSkillResponse`）：`skill-response.ts` 实现的 22 条处理器登记迁到该模块
  末尾求值自登记；主动技处理器（`registerSkillHandler`）：`skill-resolve.ts` 实现的 39 条简单
  处理器登记迁到该模块末尾求值自登记。未改任何处理器实现、分支顺序、常量、日志或技能判定。
- 运行 `npm run map:anchors` 刷新 `docs/design/arch-trigger-model.md` 锚点表并更新登记现状说明。

验证：`npx tsc --noEmit -p tsconfig.json` 仅余外部并行未提交的
`checks/engine/_checks-ai-b.ts(7657,27)`（`xushaoJieGrants` 类型不一致，本批未触碰）；
repo 基线 7 项（`_skill-id-check` / `_variant-check` / `_skill-spec-check` / `_skill-packages-check` /
`_skill-map-check` / `_context-keys-check` / `import-guard`）通过；36 个 `_checks-skills-*` 分片全过；
全量 `npm run check` 在第 5 项 `_checks-ai-b.ts` 因外部共享类型与夹具不一致中断（与本次改动无关）；
本批前默认 `skill-map` 锚点表需重跑一次。`check:selfplay:fast` 20 局 0 失败 0 拒绝
`maxSteps=423` `hashAgg=e9fd8aad0514c8f3`；`check:regression` 263 / 218 / 231 / 132 / 72 / 68，
胜方 warm / cool / warm / cool / cool / warm。台账新增 F-936。

SkillSpec 收敛第二批（主动技处理器与弃牌钩子迁出 `skill-wiring.ts`）：

- `registerSkillHandler` 剩余 13 条全部迁出：志张角【天启】迁入 `zhangjiao-zhi-skills.ts`；
  强易 / 丹争 / 反间 / 战决 / 毒武 5 条适配处理器迁入 `card-play-tail.ts` 末尾；
  陈群（族）【明典】、陈泰（族）【分间】、陆郁生（族）【侍袭】、鲁芝（族）【探锋】、
  陆抗（族）【固城】、杨修（族）【捷悟】、王凌（族）【博浪】7 条 `guardSkill` 处理器迁入
  `skill-resolve.ts` 末尾。`skill-wiring.ts` 删除 `registerSkillHandler` 导入与全部对应登记。
- `registerDiscardBatchHook`（李严【督粮】）迁入 `respond-common.ts` 末尾求值时自登记，
  `skill-wiring.ts` 不再保留该钩子导入与登记。
- 运行 `npm run map:anchors` 刷新锚点表（380 行），更新架构文档「登记现状」说明。
  未改任何处理器实现、分支顺序、常量、日志或技能判定。

验证：`npx tsc --noEmit -p tsconfig.json` 通过；repo 基线 7 项
（`_skill-id-check` / `_variant-check` / `_skill-spec-check` / `_skill-packages-check` /
`_skill-map-check` / `_context-keys-check` / `import-guard`）通过；36 个 `_checks-skills-*` 分片全过；
`check:selfplay:fast` 20 局 0 失败 0 拒绝 `maxSteps=423` `hashAgg=e9fd8aad0514c8f3`；
`check:regression` 263 / 218 / 231 / 132 / 72 / 68，胜方 warm / cool / warm / cool / cool / warm。
台账新增 F-945。

SkillSpec 收敛第三批（响应处理器按实现模块迁出自登记）：

- `skill-asks-branches.ts` 实现的 46 条单行 `registerSkillResponse` 迁到该模块末尾自登记
  （`skill-asks.ts` 仅做再导出）；`card-play-tail.ts` 实现的 3 条（甘宁神破袭选牌、徐庶谏言选类型 / 选目标）、
  `respond-batch.ts` 实现的 1 条（邓芝素简）、`pindian.ts` 实现的 1 条（蒋干谋激辩）也迁回各自实现模块。
  共迁出 51 条响应登记，`skill-wiring.ts` 删除对应登记与迁空导入。
- `skill-asks.ts` 本身已 2941 行，其中实现的 74 条响应登记暂未迁入（避免超过 3000 行上限）；
  `skill-wiring.ts` 另有 8 条内联 / 多行响应块与 4 条 `registerAutoExecute` 待后续处理。
- 运行 `npm run map:anchors` 刷新锚点表（380 行）；未改任何处理器实现、分支顺序、常量、日志或技能判定。

验证：`npx tsc --noEmit -p tsconfig.json` 通过；repo 基线 7 项通过；36 个 `_checks-skills-*` 分片全过；
`check:selfplay:fast` 20 局 0 失败 0 拒绝 `maxSteps=423` `hashAgg=e9fd8aad0514c8f3`；
`check:regression` 263 / 218 / 231 / 132 / 72 / 68，胜方 warm / cool / warm / cool / cool / warm。台账新增 F-948。

SkillSpec 收敛第四批（`skill-asks.ts` 响应处理器迁回本模块自登记）：

- `skill-asks.ts` 实现的 74 条单行 `registerSkillResponse` 从 `skill-wiring.ts` 迁到 `skill-asks.ts` 末尾自登记
  （`skill-wiring.ts` 删除对应 74 条登记与 78 个迁空导入）。
- 为把 `skill-asks.ts` 控制在约 3000 行内：把 `chooseQingxiTarget` 7 行移到 `skill-asks-branches.ts` 紧邻
  `executeQingxi` 并由 `skill-asks.ts` 再导出；同时归并文件末尾 16 处连续空行。`skill-asks.ts` 2993 行、
  `skill-asks-branches.ts` 2077 行、`skill-wiring.ts` 357 行；剩余 8 条内联响应块与 4 条 `registerAutoExecute`。
- 未改任何处理器实现、分支顺序、常量、日志或技能判定；`npm run map:anchors` 刷新锚点表（383 行）。

验证：迁移相关文件无 tsc 报错（当时工作区另有并发 WIP 导致 `negate.ts` 等外部改动存在 tsc / 基线失败，
非本批造成）；`skill-id-check` / `variant-check` / `skill-packages` / `import-guard` / `doc-links` 通过；
36 个 `_checks-skills-*` 分片全过；`check:selfplay:fast` 20 局 0 失败 0 拒绝 `maxSteps=479` `hashAgg=a768959573c0cba2`；
`check:regression` 6 局完成（263 / 218 / 107 / 153 / 67 / 78，胜方 warm / cool / warm / warm / cool / warm）。
台账新增 F-952。

SkillSpec 收敛第五批（剩余 8 条内联响应处理器迁回实现模块）：

- `masu-skills.ts` 末尾自登记 `masu_sanyao_target`（散谣，处理器从 `skill-wiring.ts` 内联块迁入）。
- `respond-common.ts` 末尾自登记 `kuailiang_jiandjiang_target`（荐降，复用本文件 `resolveJiandjiangTarget`）。
- `skill-resolve.ts` 末尾自登记 `zhonghui_zu_yuzhi_reveal`（迂志，复用本文件 `resolveYuzhiReveal`）。
- `skill-asks.ts` 末尾自登记 `zhouchu_shanduan_draw` / `_range` / `_sha` / `_limit` 四条善断确认分支（复用本文件 `confirmShanduanChoice`）；
  压缩为单行登记后 2999 行。
- `wangyun-zu-skills.ts` 藏拙段旁自登记 `wolong_jie_cangzhuo`（界卧龙诸葛）。
- `skill-wiring.ts` 删除这 8 条响应块与 11 个迁空导入，更新文件头说明；现为 276 行，仅剩 4 条 `registerAutoExecute`。
- 未改处理器实现、分支顺序、常量、日志或技能判定；已刷新 `docs/design/arch-trigger-model.md` 锚点表（383 行）。

验证：`npx tsc --noEmit -p tsconfig.json` 通过；`skill-id-check` / `variant-check` / `skill-spec-check` /
`skill-packages` / `import-guard` / `context-keys-check` 通过（`skill-map` 仅剩外部 `liuqi-sp-skills.ts` 与
`coop-new-skills.ts` 的 `registerDamageAftershock|afterDamageCard order=45` 冲突）；36 个 `_checks-skills-*` 分片全过；
`check:selfplay:fast` 20 局 0 失败 0 拒绝 `maxSteps=479` `hashAgg=4a7457f1070b3126`；
`check:regression`：256 / 217 / 107 / 153 / 67 / 78，胜方 warm / cool / warm / warm / cool / warm。台账新增 F-959。

SkillSpec 收敛第六批（最后 4 条 `registerAutoExecute` 迁回实现模块）：

- `auto-execute.ts` 的内置处理表补入 `lisu_kuizhu_resume`（李肃馈珠）与 `yangzhong_zu_juetu_resume`（羊祜族·绝途）：
  两者都是询问结束后调用已导入的 `enterDiscardPhaseOrSkip(state, general)`。
- `respond-tail.ts` 末尾自登记 `lukai_xuanzhu_settle`（直接调用本文件 `settleXuanzhu`）与 `shefu_resume`（复用本文件
  `resolveBorrowSwordSlashUse` 与从 `respond-simple.ts` 导入的 `resolveLuanwuSlashUse`）。
- `skill-wiring.ts` 删除 4 条 `registerAutoExecute` 块与迁空导入（`registerAutoExecute`、`resolveLuanwuSlashUse`、
  `resolveBorrowSwordSlashUse`、`settleXuanzhu`、`ShefuResume`），更新文件头；现为 242 行，`register*` 调用清零。
- 未改处理器实现、分支顺序、常量、日志或技能判定；已刷新 `docs/design/arch-trigger-model.md` 锚点表（381 行）。

验证：`npx tsc --noEmit -p tsconfig.json` 通过；`skill-id-check` / `variant-check` / `skill-spec-check` /
`skill-packages` / `import-guard` / `context-keys-check` 通过（`skill-map` 仅剩外部 `liuqi-sp-skills.ts` 与
`coop-new-skills.ts` 的 `afterDamageCard order=45` 冲突）；36 个 `_checks-skills-*` 分片全过；
`check:selfplay:fast` 20 局 0 失败 0 拒绝 `maxSteps=479` `hashAgg=bf2e69f7589ae4bc`（与上批仅 seed=1004 差异，
同时间外部修改了 `local-ai-play-candidates.ts`）；`check:regression`：256 / 217 / 107 / 153 / 67 / 78，
胜方 warm / cool / warm / warm / cool / warm。台账新增 F-960。
