# 武将操作手册：生成、审校与断言

目标：把「逐将手写 500 份操作手册」改成「技能组武将卡 + 通用逻辑卡 + 可执行断言」三层知识库。生成器负责 100% 的机械事实与草稿，作者只审校高价值差异；手册不是静态散文，每条确认规则最终都能落到检查片或探针场景。

## 一、三层结构

| 层 | 复用粒度 | 内容 | 来源 |
|---|---|---|---|
| 技能组武将卡 | 同技能组的武将及变体合并一张 | 共有技能、各形态文本/数值差异、组合定位与候选规则 | `generals.ts` 技能文本 + `general-archetypes.ts` + 实现/AI/检查引用扫描 |
| 通用逻辑卡 | 跨武将（`common/<topic>.md`） | 给牌、补牌、过牌与牌差、直伤、集火、杀与命中、多刀、锦囊、控制、装备、判定、留牌防御、回复生存、手牌管理、卖血、转化、响应、队友协作、牌序、残局、蓄爆、模式、技能发动等通用判断 | 生成器内置模板 + 作者确认注解 |
| 可执行断言 | 按规则条目 | 「某局面应该/不应该选某动作」的最小断言或 `probe-next` 场景 | `checks/engine/` 现有断言与后续审校产出 |

**不单独给技能建 md**（逐技能卡会导致文档数量爆炸）。同一武将家族的聚合规则：

1. 先按中文名去变体前缀（界 / 谋 / SP / 族 / 神 / 势 / 闪 / 竞）得到家族名；
2. 在同一家族内，按技能基 id 集合是否相交再聚类：共享基技能的变体合并（如 **郭嘉 + 界郭嘉** 共享天妒/遗计，写在同一张 `generals/guojia&guojia_jie.md`）；
3. 技能组不同的同族武将分开成卡（如 **谋郭嘉**、**SP郭嘉** 各自一张卡），只在卡内“同族其他技能组”列链接；
4. 找不到同名基武将的变体（如只有「界陈群」）按独立技能组处理，不强行继承；
5. 给牌、补牌、直伤、集火等跨武将复用的判断写进 `common/`，武将卡只放技能差异并链接到对应通用逻辑卡；
6. 组卡文件名包含组内全部武将 id（`&` 连接，无空格以便 Markdown 链接解析），例如 `guojia&guojia_jie.md`，检索 `guojia` 或 `guojia_jie` 都能命中同一张卡。

## 二、事实与生成物

生成命令（在 `client/` 下）：

```bash
npm run handbook:gen                 # 试点批次（PILOT_IDS）
npm run handbook:gen -- --all        # GENERALS 全部武将
npm run handbook:gen -- --ids=guojia,liubei
npm run handbook:check               # 源哈希 / 文件完整性校验
```

产物在 `docs/handbook/`：

- `generals/<memberId&memberId>.md`：同技能组武将及变体合并卡（唯一人读武将文档与攻略的唯一存放处），文件名列出组内全部武将 id（如 `guojia&guojia_jie.md`）；含 frontmatter（`sourceHash`，有攻略覆盖项时附 `guideCovers: [...]`）、形态详情、需作者确认的进阶操作/定位疑点（仅在有确认项时列）、技能组与差异、攻略整理（多来源整合）、已内化通用口径、重新生成命令；攻略整理小节由作者直接在本文件内维护，生成器重写其他小节时原样保留该小节，不再从外部攻略 JSON 渲染；初始内容已按技能/其他要点归并，跨来源去重，与权威描述等价的复述省略；
- `data/<memberId&memberId>.json`：技能组结构化事实与成员事实，供后续 LLM 整理和断言生成消费；
- `common/<topic>.md`：通用逻辑卡（覆盖给牌、补牌、过牌与牌差、直伤、集火、杀与命中、多刀、锦囊、控制、装备、判定、留牌防御、回复生存、手牌管理、卖血、转化、响应、队友协作、牌序、残局、蓄爆、模式、技能发动等），列出核心口径、已内化通用口径、自动断言建议（开发项）与关联的已生成武将卡；
- `data/common/<topic>.json`：通用逻辑卡的结构化事实；
- `manifest.json`：生成索引与源哈希（`inventory` / `entries` / `commonDocs`），不含逐将目录；schema 4 起不再内嵌 `catalog`；
- `catalog.json`：全部武将的定位、所属技能组、审校优先级与是否已生成的目录快照，是唯一全量目录（README 的审校队列也由它生成，`manifest.json` 不再重复存一份）；
- `generals/README.md`、`data/README.md`、`common/README.md`、`data/common/README.md`：各子目录的结构、文件用途与攻略维护方式说明（随生成器写出）；
- `README.md`：本批试点、通用逻辑卡清单与下一步队列。
- 攻略已完全并入 `generals/*.md`：不再有 `client/data/handbook-guides/`，也不再保留 `docs/handbook/annotations/`（`handbook:check` 发现任一旧目录会报错）；`data/<memberId&memberId>.json` 不重复存攻略正文。

技能组内部 id 取组内无变体前缀的基武将 id（如 `guojia`、`liubei`），用于 manifest 索引与文件命名；没有基武将时取组内排序第一个成员 id。`--ids` 传入任意成员 id 会自动补齐同组变体，并生成长文件名（成员 id 以 `&` 连接）。

权威口径：技能文本只信 `client/src/engine/generals.ts`；流派只信 `client/src/engine/general-archetypes.ts`；引用计数是静态 token 扫描（`src/engine`、`src/modes` 为实现，`local-ai*` / `ai-*` 为 AI，`checks/` 为检查），不等同于「实现正确」或「AI 已理解」。武将数量、技能数、将池规模等随 `GENERALS` / `BRAWL_POOL_IDS` 变化，不在本文写死，以生成的 `manifest.json` / `catalog.json` 为准。

## 三、内化边界与作者确认项

生成器把内容分为两层：

1. **已内化通用口径**（`status: internalized`、`confidence: template`、`internalized: true`）：简单、可模板化的基础操作直接作为操作逻辑展示，不再逐条向作者要确认。
   - 定位类：按主分类给出通用核心循环，副标签给风险或留牌提醒；
   - 技能类：按 `SkillType` / `SkillTrigger` 与技能文本中的关键词（限次、弃置、失去体力、翻面、横置、判定、视为/当作、手牌上限、距离、花色、点数、主公技、共享等）生成基础条目；
   - 通用逻辑卡（`common/`）同样直接内化，只有发现例外时才由作者注解覆盖。
2. **需作者确认的进阶操作 / 定位疑点**（`buildAdvancedItems`，`status: pending`）：只列自动模板无法可靠推断的高价值确认项：
   - 定位为特殊/未分类、或子流派特殊的武将，请求说明主要职责、强势回合、核心循环与最怕的应对；
   - 技能零实现引用，无法确认实际运行逻辑；
   - 同组形态技能文本/数值不同，询问哪些操作按形态分开；
   - 按技能文本抽出的有限高信号进阶提示：限定/限次使用时机、转化优先级、改判/控顶、卖血安全线、给牌/分配目标、补牌资源分配、弃牌代价、主动发动时机（每技能至多取高优先级两项，组内最多六项）。

这些确认项不是策略定论。作者维护的攻略内容直接写在技能组武将卡 `docs/handbook/generals/<memberId&memberId>.md` 的「攻略整理（多来源整合）」小节里（技能组共用，生成器保留不覆盖）；不再单独存 `client/data/handbook-guides/<groupId>.json`。

攻略写法：卡片「攻略整理（多来源整合）」小节由 `**攻略来源**` 编号列表 + `### 技能/其他要点` 下的 `- 条目` 组成，条目末尾用 `（来源：[N]）` 标注来源，可多个编号并列；同一要点只写一条。初始内容由多来源攻略按技能/其他要点归并、跨来源去重、与权威技能描述等价的复述（完全一致 / 被描述包含 / 二元组覆盖 ≥ 0.9）省略而来；后续人工增补直接编辑该小节即可。frontmatter 的 `guideCovers` 记录攻略已覆盖的进阶确认项（`kind` 或 `kind·技能名` 匹配，`["*"]` 表示全部收起），重新生成时对应确认项自动收起；攻略内容必须来自可核查的公开攻略并保留来源链接，与 `generals.ts` 冲突时以技能文本为准。

内容示例：

```json
{
  "status": "reviewed",
  "confirmedRules": ["确认后的规则文本"],
  "notes": "补充说明"
}
```

生成器会把 `review.status`、`confirmedRules`、`notes` 合并进 JSON 与人读卡。确认后的文本若涉及可判定行为，应在 `checks/engine/` 补「修复前会红」的断言，或在 `probe` 脚本留复现场景；除攻略整理小节与 `guideCovers` 外，不要手改生成文件，因为下次生成会覆盖。

## 四、审校队列

`catalog.json` 给每名武将算一个 `reviewScore`，只用于排序、不是强度/质量评分。加分项：

- 特殊/未分类流派；
- 变体；
- 技能零实现引用、无 AI 引用、无检查引用；
- 主公技模式差异；
- 长文本技能与高风险关键词（限次、判定、翻面、横置、转化、花色、点数、手牌上限等）。

`README.md` 列出试点技能组、通用逻辑卡和未生成条目中优先级最高的一批。人工审校按「高危缺口 → 高复杂度 → 高热度对局」推进，其余条目留在自动草稿即可，先保证全覆盖再逐个补断言。同技能组武将共用一张卡，确认一条规则即可覆盖郭嘉/界郭嘉等共享技能组的形态；跨武将的通用判断写在 `common/`，不必在每个武将卡里重复。

## 五、过期检测与后续接线

- 每张技能组武将卡和通用逻辑卡都带 `sourceHash`（对组内成员哈希、技能差异、候选规则、关联通用逻辑等取哈希；不包含作者维护的攻略正文）；`npm run handbook:check` 会重算并对比，技能文本/流派/引用/分组/`guideCovers` 一变就报「需重新生成」，并校验卡片与数据文件齐全、`catalog.json` 条目数与当前 `GENERALS` 一致、`docs/handbook/annotations/` 与 `client/data/handbook-guides/` 旧目录已移除。
- 生成时只清理由合并失效的旧逐将文件；不再生成 `skills/` 逐技能 md，生成器里的逐技能事实/渲染/旧 `annotations/skills/` 路径已删除。
- `handbook:check` 已并入 `npm run check`：检查片 `checks/repo/_handbook-check.ts` 以只读方式调用它（单跑 `npm run check -- handbook`）；源一变整轮检查就会红，按提示运行 `npm run handbook:gen` 即可。
- `manifest.json` 当前为 schema 4（不再内嵌 `catalog`；全量目录只在 `catalog.json`）。
- 后续阶段：把攻略整理小节里的规则批量转成断言/探针；按审校队列逐步扩大生成批次；把已确认规则作为 AI 离线评估的候选特征。

---

## 相关文档

- 上游： [generals.ts 技能文本](../../client/src/engine/generals.ts)、[data-general-calibration.md](data-general-calibration.md)（标签校准口径）
- 旁路： [ai-keep-tendency.md](ai-keep-tendency.md)（留牌倾向）、[ai-decision-chain.md](ai-decision-chain.md)（AI 决策链）
- 下游： [test-skill-audit.md](test-skill-audit.md)（技能覆盖审计）、[docs/handbook/README.md](../handbook/README.md)（生成产物）
- 试点记录：[docs/log/2026-12-25-general-handbook-pilot.md](../log/2026-12-25-general-handbook-pilot.md)