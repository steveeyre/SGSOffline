# data/common/ — 通用逻辑结构化事实（机读）

本目录由 `client/scripts/gen-general-handbook.mjs` 生成，与 `../../common/<topic>.md` 一一对应（同主题名、不同扩展名），不要手改。

## 文件用途

- `<topic>.json`：单个通用逻辑主题的结构化事实：`id` / `title` / `summary` / `rules`（已内化口径）/ `checks`（断言建议）/ `related` 与 `relatedGroupIds`（关联的已生成技能组卡）/ `review` / `sourceHash`；
- 关联规则由各技能组 `commonTopicIds` 汇总而来，`sourceHash` 与 `../../manifest.json` 的 `commonDocs[].sourceHash` 对应。

## 校验与重生成

- `cd client && npm run handbook:check`；
- 重生成：`cd client && npm run handbook:gen`。
