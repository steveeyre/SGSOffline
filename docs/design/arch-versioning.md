# 版本与发布（Semantic Versioning）

> 当前版本：**1.0.0**（以根目录 `package.json` 的 `version` 为唯一事实源）。

版本号遵循[语义化版本 2.0.0](https://semver.org/lang/zh-CN/)：`MAJOR.MINOR.PATCH`，**每次提交都要更新版本号**并在 [CHANGELOG.md](../../CHANGELOG.md) 顶部登记本次改动。

## 递增规则

| 段 | 何时递增 | 本项目的例子 |
|---|---|---|
| `MAJOR` | 不向后兼容的改动：存档 / 日志格式不兼容、对外函数签名或文件布局破坏性调整、已发布行为口径被推翻 | 存档结构不兼容升级 |
| `MINOR` | 向后兼容的新增：新玩法模式、新武将 / 新技能、新卡牌、新的默认开启能力 | 新增一个玩法模式或一批武将 |
| `PATCH` | 向后兼容的修复与打磨：规则 bug 修复、AI 策略调优、界面与性能改进、文档与检查修正 | 修复技能结算顺序、调整 AI 评分 |

- 一次提交只做一次版本递增；不兼容改动必须在 `CHANGELOG.md` 对应条目中显式说明。
- 纯文档 / 检查修正同样递增 `PATCH`，保证提交与版本一一对应。
- 1.0.0 为当前正式版本起点；1.0 之前的开发记录已归档至 `docs/archive/`。

## 每次提交的固定动作

1. 递增版本并同步所有版本字段与 `CHANGELOG.md` 占位条目：
   ```bash
   npm run version:bump -- patch    # 或 minor / major
   ```
   该命令同步根目录、`client/`、`shared/` 的 `package.json`、`package-lock.json` 与 `README.md` 的版本标记，并在 `CHANGELOG.md` 顶部插入新版本小节。
2. 补全 `CHANGELOG.md` 新版本条目（按改动类型归类：新增 / 变更 / 修复）。
3. 提交前运行版本一致性检查（已包含在 `npm run check` 中）：
   ```bash
   npm run version:check
   ```
4. 提交信息使用约定式前缀（`feat:` / `fix:` / `docs:` / `chore:` 等），与版本级别对应：`feat:` 通常 `MINOR`，`fix:` / 其他 `PATCH`，不兼容改动标注 `BREAKING CHANGE` 并用 `MAJOR`。

## 校验点

- 根目录、`client/`、`shared/` 三处 `package.json` 版本一致且符合 `MAJOR.MINOR.PATCH`。
- `package-lock.json` 的根与 workspace 版本一致。
- `README.md` 含 `**版本 x.y.z**` 标记，`CHANGELOG.md` 含 `## [x.y.z]` 条目。
- 以上由 `client/checks/repo/_version-check.ts`（`npm run check -- version`）守护。

## 相关文档

- 协作约定与提交纪律：[AGENTS.md](../../AGENTS.md)
- 操作手册（改代码 / 修 bug 的固定闭环）：[arch-ai-operations.md](arch-ai-operations.md)
- 更新日志：[CHANGELOG.md](../../CHANGELOG.md)
- 文档索引：[docs/README.md](../README.md)
