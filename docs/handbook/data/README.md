# data/ — 技能组结构化事实（机读）

本目录由 `client/scripts/gen-general-handbook.mjs` 生成，与 `../generals/<memberId&memberId>.md` 一一对应（同文件名、不同扩展名），供后续 LLM 整理与断言生成消费；不要手改。

## 文件用途

- `<memberId&memberId>.json`：技能组事实。主要字段：
  - `group`：技能组 id / 名称 / 成员 id；
  - `members`：各形态的体力、性别、势力、将池、流派、技能与引用计数、已内化规则候选、待确认项；
  - `skills`：按技能 baseId 汇总的变体、权威描述、归属武将与实现/AI/检查引用；
  - `ruleCandidates`：已内化通用口径；`advancedItems`：待作者确认的进阶操作 / 定位疑点（已按 md 的 `guideCovers` 收起）；
  - `commonTopicIds`：关联的通用逻辑卡主题；`familyGroups`：同族其他技能组；
  - `review`：审校状态、已确认规则、备注；`sourceHash`：与 `../manifest.json` 的 `entries[].sourceHash` 同步。攻略正文只保存在 `../generals/<memberId&memberId>.md`，本目录不重复存 `guides`。
- `common/<topic>.json`：通用逻辑卡的结构化事实，见 `common/README.md`。

## 校验与重生成

- `sourceHash` 变化由 `cd client && npm run handbook:check` 报出（已接入 `npm run check`）；
- 改源后重生成：`cd client && npm run handbook:gen -- --all`。
