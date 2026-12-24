# 实践 08 集成验收与运行说明：`/changes`

- 验收人：Chrono-Sharon（组长、丙，非功能代码主要实现者）
- 小组：第 28 组（SoftwareGrp28）
- 需求 Issue：[#4](https://github.com/SoftwareGrp28/pi-hunnu-2026/issues/4)
- 看板：<https://github.com/orgs/SoftwareGrp28/projects/2/views/1>

## 一、固定版本

| 项目 | 提交号 |
| --- | --- |
| 课程版基线 | `c3cc91632d0a1950fb122605b190233f2aa0006e` |
| 小组代码交付版本（已在独立新检出目录复验） | `5a6e61b4aa99cd58ba81c48ffee971b7b4d79398`（PR #5、#8、#10 已合入） |

![版本与环境](assets/08/01-version.png)

## 二、环境与运行说明

**环境**：Windows 11、Node.js v24.14.1（要求 `>=22.19.0`）、npm、Git for Windows（Pi 的 bash 工具与 `pi-test.ps1` 需要 Git Bash）、已配置模型 API Key。

**在全新检出目录中的步骤**（本次验收在 `D:\pi\p8-fresh\pi-hunnu-2026` 实际执行）：

```powershell
git clone --branch main https://github.com/SoftwareGrp28/pi-hunnu-2026.git
cd pi-hunnu-2026
npm ci
# 仓库不包含 packages/ai/src/providers/data（模型目录数据），首次运行前生成：
cd packages/ai
node catalog/generate.ts --strict --data-only
cd ../..
.\pi-test.ps1
```

- `npm ci` 实测 `added 335 packages in 30s`，无需执行 `npm run build`。
- 首次启动若询问项目信任，选择信任；自动化复验可加 `--approve`。
- **扩展加载方式**：扩展在 `.pi/extensions/session-changes.ts`，是项目级扩展，从仓库根目录启动时自动加载（启动日志 `[Extensions] project` 可看到）；不自动加载时可用 `.\pi-test.ps1 -e .pi/extensions/session-changes.ts` 显式指定。
- 自动化复验（本次使用）：`.\pi-test.ps1 --mode rpc --approve`，然后向 stdin 发送 `{"type":"prompt","message":"/changes"}`，从 stdout 的 `extension_ui_request`（`method: notify`）读取结果。
- 随附截图均为实际在 Windows Terminal 中操作 Pi 界面的截图（同版本演示目录 `D:\pi\p8-demo`）；数据结果与本次 `D:\pi\p8-fresh` 新检出目录的复验一致。

**示例输入与预期结果**：在会话中让 Pi 用 `write` 新建 `docs/new.md`，用 `edit` 修改 `src/a.ts` 两次，然后输入：

```text
/changes
```

预期输出（文件集合与 `git status --short` 一致；未跟踪的新文件只显示 `A` 和次数）：

```text
本次会话修改 2 个文件：
  A docs\new.md                       write ×1
  M src\a.ts             +2 -0        edit ×2
```

![小组版 Pi 启动界面：`[Extensions]` 中列出 `session-changes.ts`](assets/08/06-run.png)

## 三、验收结果

验收在独立新检出目录中按上面的步骤重新安装、生成模型数据、从源码启动课程版 Pi `1.5.2`，并使用同一输入对比课程版基线（无扩展）与小组交付版本。

### 1. 正常使用：原版与小组版同一输入对比

任务输入（两版相同）：`write docs/new.md`（三行 `# Demo` / `hello` / `world`）、`read src/a.ts`、两次 `edit src/a.ts` 追加 `// edit1`、`// edit2`；两版都成功生成了相同文件内容。

| 版本 | `/changes` 的实际结果 |
| --- | --- |
| 原版（课程版基线 `c3cc916`） | `/changes` 不是扩展命令，被当作普通提问发给模型（RPC `disposition: "started"`）；模型自行读文件并总结了会话改动（截图 02），没有 `/changes` 命令的文件列表输出 |
| 小组版（`5a6e61b4a`） | `/changes` 作为扩展命令立即执行（`disposition: "handled"`），输出文件列表：`A docs\new.md write ×1`、`M src\a.ts +2 -0 edit ×2`，与 `git status --short`（`M src/a.ts`、`?? docs/`）一致（截图 03） |

![原版 /changes 的实际结果](assets/08/02-original.png)

![小组版 /changes 的实际结果](assets/08/03-group.png)

**结论**：正常使用通过。

### 2. 边界情况

| 场景 | 实际输出 | 与预期 |
| --- | --- | --- |
| 删除已修改的 `docs/new.md` 后再 `/changes` | 仍列出两个文件；`docs\new.md` 状态显示 `?`，不报错 | 一致（降级处理） |
| 非 git 目录（删除 `.git` 后）执行 `/changes` | 只显示 `? docs\new.md write ×1` 与 `? src\a.ts edit ×2`，不显示 `+/-`，不报错 | 一致 |
| 空会话（`new_session` 后）执行 `/changes` | `本次会话还没有修改文件（仅统计 write/edit）` | 一致 |
| 新会话只调用 `read` 后执行 `/changes` | `本次会话还没有修改文件（仅统计 write/edit）` | 一致（只读工具不计入） |

![空会话边界情况实际输出](assets/08/04-boundary.png)

上图为空会话边界（`/new` 后执行 `/changes`）的实测界面；其余边界场景按上表逐项执行，结果与预期一致。

**结论**：边界情况通过。

### 3. 回归验证

- 单元测试（新检出目录中 `packages/coding-agent`）：`vitest run test/session-changes.test.ts` → `Test Files 1 passed (1)`，`Tests 4 passed (4)`。
- `/session` 同源统计（RPC `get_session_stats`）：`success: true`，返回字段含 `tokens`、`cost`、`userMessages` 等。
- HTML 导出（RPC `export_html`）：`success: true`，生成 `pi-session-*.html`。
- `write`/`edit` 工具行为：文件内容与预期一致（`docs/new.md` 三行；`src/a.ts` 末尾两行注释）。
- 改动范围：`5a6e61b4a` 相对需求文档提交 `193fe664a` 只新增/修改 `.pi/extensions/session-changes.ts` 与 `packages/coding-agent/test/session-changes.test.ts`（以及验收记录），未改现有源码。

![回归验证实际输出](assets/08/05-regression.png)

**结论**：回归验证通过。

## 四、验收结论

对照需求 Issue #4 的三条验收条件（正常、边界、回归），小组交付版本 `5a6e61b4a` 在独立新检出目录中全部通过；验收由非功能主要实现者（丙）完成。需求 Issue #4 已关闭并处于看板 Done 状态。

## 五、组员账号与对应贡献

| 组员 | GitHub 账号 | 贡献 |
| --- | --- | --- |
| 赵禹翔（组长、丙） | Chrono-Sharon | 需求分析与需求 Issue #4、任务拆分与指派、复核并合并 PR #8、`/changes` 三条验收用例实测与验收记录（PR #10、本文件）、实践 08 新检出复验与运行说明 |
| zheng yiting（甲） | Chuixiyue | 实现 `collectChangedFiles(entries)` 统计函数与 4 个单元测试（PR #8、任务 #7） |
| gulingyu（乙） | yuuuuoooo | 实现 `/changes` 命令层、git 状态/行数查询与降级处理（PR #5、任务 #6） |

关键 PR：[#5](https://github.com/SoftwareGrp28/pi-hunnu-2026/pull/5)、[#8](https://github.com/SoftwareGrp28/pi-hunnu-2026/pull/8)、[#10](https://github.com/SoftwareGrp28/pi-hunnu-2026/pull/10)。
