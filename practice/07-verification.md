# 实践 07 验收记录：`/changes` 会话改动一览

- 验收人：Chrono-Sharon（丙）
- 关联需求 Issue：[#4](https://github.com/SoftwareGrp28/pi-hunnu-2026/issues/4)
- 本任务 Issue：[#9](https://github.com/SoftwareGrp28/pi-hunnu-2026/issues/9)
- 验收基线：`90335dceed46d2d5ad7871b15f8e6152497848eb`（`main`，已合入 PR #5 与 PR #8）
- 环境：Windows 11，Node v24.14.1，课程版 Pi `1.5.2` 从源码启动，模型 `deepseek-v4-pro`

## 一、运行说明

1. 取 `main`（含 `.pi/extensions/session-changes.ts` 与 `packages/coding-agent/test/session-changes.test.ts`）：

   ```powershell
   git clone --branch main https://github.com/SoftwareGrp28/pi-hunnu-2026.git
   cd pi-hunnu-2026
   npm ci
   ```

2. 仓库的 `packages/ai/src/providers/data/` 不入库，首次运行前先生成模型数据（需要网络，可配代理）：

   ```powershell
   cd packages/ai
   node catalog/generate.ts --strict --data-only
   cd ../..
   ```

3. 从源码启动（项目级扩展会随 `.pi/extensions/` 自动加载，启动日志的 `[Extensions] project` 可见本项目扩展）：

   ```powershell
   .\pi-test.ps1
   ```

4. 在会话里让 Pi 用 `write` 新建文件、用 `edit` 改文件，然后执行：

   ```text
   /changes
   ```

   无参数；输出格式为 `状态 相对路径 +N -M 工具×次数`。

5. 无人值守复现可使用 RPC 模式（本次验收即如此运行）：

   ```powershell
   .\pi-test.ps1 --mode rpc --approve --extension .pi/extensions/session-changes.ts
   ```

   向 stdin 发送 `{"type":"prompt","message":"/changes"}`，从 stdout 的 `extension_ui_request`（`method: notify`）读取结果。

## 二、验收结果

### 用例 1（正常使用）：修改后列表与 git 状态一致

**输入**：在 git 仓库里让 Pi 完成一次任务——`write` 新建 `docs/new.md`（三行 `# Demo` / `hello` / `world`），`read` 后用 `edit` 两次在 `src/a.ts` 末尾分别追加 `// edit1`、`// edit2`。随后执行 `/changes`。

**实际结果**：会话记录中的工具调用为 `write docs/new.md`、`edit src/a.ts`、`edit src/a.ts`；`git status --short` 为 ` M src/a.ts` 与 `?? docs/`；`/changes` 输出：

```text
本次会话修改 2 个文件：
  A docs\new.md                       write ×1
  M src\a.ts             +2 -0        edit ×2
```

文件内容核对：`docs/new.md` 为三行文本；`src/a.ts` 末尾为 `// edit1`、`// edit2`。**通过**。

> 说明：`docs/new.md` 未被 git 跟踪，`git diff --numstat` 不统计未跟踪文件，所以新建文件只显示状态 `A` 与次数，不显示 `+N -M`；文件集合与 `git status` 一致，符合任务 #6/#7 的验收口径。

### 用例 2（边界情况）

| 子用例 | 操作 | 实际输出/结果 | 结论 |
| --- | --- | --- | --- |
| 改过的文件被删除 | 删除 `docs/new.md` 后再执行 `/changes` | 仍列出两个文件，`docs\new.md` 状态为 `?`，其余字段正常，命令不报错、会话继续 | 通过 |
| 非 git 目录 | 删除 `.git` 后再次执行 `/changes` | 输出 `? docs\new.md write ×1` 与 `? src\a.ts edit ×2`，不显示 `+/-`，不报错 | 通过 |
| 空会话 | `new_session` 后直接执行 `/changes` | `本次会话还没有修改文件（仅统计 write/edit）` | 通过 |
| 只调用只读工具 | 新会话中只用 `read` 读取 `src/a.ts` 后执行 `/changes` | `本次会话还没有修改文件（仅统计 write/edit）` | 通过 |

### 用例 3（回归）

| 检查项 | 方法 | 结果 |
| --- | --- | --- |
| 单元测试 | 在 PR #8 分支运行 `node_modules/.bin/vitest run test/session-changes.test.ts`（`packages/coding-agent`） | `Test Files 1 passed (1)`，`Tests 4 passed (4)`，389ms |
| 会话统计 | RPC `get_session_stats` | `success: true`，返回字段含 `tokens`、`cost`、`userMessages` 等，与基线一致 |
| 导出 | RPC `export_html` | `success: true`，生成 `pi-session-*.html` |
| `write`/`edit` 行为 | 用例 1 的文件内容核对 | 文件内容与预期一致 |
| 改动范围 | `git diff --stat 193fe664a 90335dcee` | 仅新增 `.pi/extensions/session-changes.ts` 与 `packages/coding-agent/test/session-changes.test.ts`，未改任何现有源码 |

## 三、交叉评审记录

- **PR #5**（`feat: 实现 /changes 命令统计会话修改文件`，任务 #6）：已合入 `main`。
- **PR #8**（`实践课7：实现会话改动统计函数`，任务 #7）：评审人 Chrono-Sharon 在 PR 中留下运行记录（4 个用例全部通过）、用例输入/结果表与两条非阻塞建议，随后合并（merge commit `90335dcee`）。
  - 非阻塞建议：① `resolve(process.cwd(), p)` 依赖进程 cwd，若后续发现 Pi 以其他目录启动时的相对路径差异，可改为按会话 cwd（`ctx.sessionManager.getCwd()`）解析；② 文件末尾补换行。
- **本验收 PR**：新增本文件 `practice/07-verification.md`，由组长/丙署名；请另一位组员复核后合并。
