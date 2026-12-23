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
- [触发器模型](../design/arch-trigger-model.md)
- [待响应上下文口径](../design/data-pending-context.md)
