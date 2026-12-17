# 实践 06 需求分析：/changes 会话改动一览

**小组**：SoftwareGrp28（第 28 组，3 人）
**仓库**：<https://github.com/SoftwareGrp28/pi-hunnu-2026>
**基线提交**：`8e8736c55898a6f1f452293426d16d7347b583d0`（`git rev-parse HEAD`）
**课程版 Pi**：`1.5.2`，按实践 03 方式从源码启动 `.\pi-test.ps1`

---

## 一、现状分析

**场景**：用 Pi 改一个功能，经过多轮对话，它先后 `write` 新建了文件、`edit` 改了现有文件。提交前想快速确认“这次会话到底动了哪些文件、各改了多少”，而不是在几十条工具调用记录里翻。

| 用户想完成什么 | 原版如何操作，实际结果是什么 | 还缺什么 |
| --- | --- | --- |
| 看这次会话改了哪些文件 | 只能回翻对话里的 `write`/`edit` 工具调用；或自己执行 `/session` 看统计（只有消息数、token、成本，不列文件） | **会话维度**没有文件清单 |
| 用 git 看改动 | `git status` / `git diff --stat` 显示的是整个工作区的改动，混有会话开始前就存在的修改、其他人改的文件；新建的未跟踪文件还要另外看 | 分不清哪些是**本次会话**产生的 |
| 是否有等价能力 | `slash-commands.ts` 24 个内置命令里没有 changes/diff 类；`examples/extensions/` 中 `git-checkpoint.ts` 做的是每轮打 stash 供 `/fork` 恢复，`dirty-repo-guard.ts` 是切会话时拦截，都不做“会话改动了什么”的汇总 | 确认缺口存在 |

**结论**：会话记录里已经完整保存了每次工具调用（assistant 消息的 `toolCall` 块带工具名与 `arguments.path`），只缺一个从会话数据里提取、汇总并展示的命令。数据现成，不用新埋点。

---

## 二、需求描述

- **谁**：用 Pi 改代码、准备提交或写报告的人。
- **场景**：多轮改动之后，提交前检查本次会话触碰了哪些文件。
- **怎么触发与看到什么**：会话里执行 `/changes`，弹出一段列表，例如

  ```
  本次会话修改 2 个文件（共 3 次写入）：
    M src/a.ts        +12 -3    edit ×2
    A docs/new.md     +40 -0    write ×1
  ```

  其中 `A`/`M` 来自 git 状态（新文件 / 已修改），`+N -M` 来自 `git diff --numstat`；非 git 仓库或取不到时只显示路径与次数，不报错。
- **统计口径**：扫描当前会话分支里 assistant 消息的 `toolCall` 块，取 `write`、`edit` 两类工具，按 `arguments.path` 归一为绝对路径后去重计数；只读工具（`read`）和 `bash` 不计。
- **范围**：只读汇总，不改文件、不执行提交；只统计 `write`/`edit` 两种工具，不解析 `bash` 里做的改动（列表里会注明“仅统计 write/edit”）。不做跨会话对比、不展示 diff 正文（需要时用 `git diff <path>`）。

**为什么值得做**：这是 agent 编码会话里最常用的核对动作（“这次改了啥”）；数据已经在会话里，功能天然属于会话层；能当场演示——让 Pi 改两个文件，`/changes` 一行行对得上 `git status`。

---

## 三、实现思路

**只走扩展，不改核心。** 在 `.pi/extensions/session-changes.ts` 中：

```ts
function collectChangedFiles(entries: SessionEntry[]): Map<string, { writes: number; edits: number }> {
  // 遍历 message(assistant) 的 content 中 type === "toolCall" 的块
  // name === "write" | "edit"，取 arguments.path，resolve 后按文件累加次数
}

pi.registerCommand("changes", {
  description: "List files written or edited in this session",
  handler: async (_args, ctx) => {
    const files = collectChangedFiles(ctx.sessionManager.getBranch());
    if (files.size === 0) return ctx.ui.notify("本次会话还没有修改文件（仅统计 write/edit）", "info");
    // 对每个路径执行 git status --porcelain / git diff --numstat，拼成列表
    ctx.ui.notify(report, "info");
  },
});
```

接口依据：`packages/ai/src/types.ts`（assistant 消息 `content` 中 `type: "toolCall"` 的块含 `name`、`arguments`）；`docs/extensions.md:1203`（`ctx.sessionManager.getBranch()`）、`:1737`（`pi.registerCommand`）、`:79`（`ctx.ui.notify`）；git 状态/行数用 `pi.exec("git", [...])`。项目级扩展放 `.pi/extensions/` 自动加载。

### 三人分工

| 人 | 负责 | 产出 | 依赖 |
| --- | --- | --- | --- |
| 甲 | 纯函数 `collectChangedFiles(entries)`：遍历 toolCall、识别 write/edit、路径归一、去重计数 | 函数 + 4 个单测（只 write / 多次 edit 同文件 / 只 read 不计 / 空会话） | 无，先动 |
| 乙 | 命令层：git 状态与 numstat 查询、列表格式化、非 git 仓库与文件已删除时的降级 | `session-changes.ts` 可运行 | 依赖甲的返回结构 |
| 丙 | 验收：三条用例各跑一遍、与 `git status` 对账、录演示、更新 Issue 与本文件 | 验收记录 + 截图 | 全程并行，最后收口 |

接口只有 `collectChangedFiles(entries) => Map<path, {writes, edits}>`。甲先给签名和样例，乙可先用假数据并行开发。

---

## 四、验收条件

| # | 类型 | 操作或输入 | 预期结果 |
| --- | --- | --- | --- |
| 1 | 正常使用 | 在 git 仓库里让 Pi 先 `write` 新建 `docs/new.md`，再 `edit` 修改 `src/a.ts` 两次；执行 `/changes` | 列表出现两个文件：`docs/new.md`（A，write ×1）与 `src/a.ts`（M，edit ×2，带 `+N -M`）；文件集合与 `git status --short` 中这两个文件一致 |
| 2 | 边界情况 | ① 新会话未改任何文件执行 `/changes`；② 非 git 目录里改一个文件；③ 改过的文件在 `/changes` 之前被删除；④ 只调用了 `read`/`bash` 没有写入 | ① 提示“本次会话还没有修改文件”；② 仍列出路径与次数，不显示 `+/-`，不报错；③ 不崩溃，该项标记为缺失或跳过；④ 不把只读工具计入文件列表 |
| 3 | 回归 | 执行 `/session`、`/export a.html`，并正常使用 `write`/`edit` 工具 | `write`/`edit` 行为不变、文件内容正确；`/session`、`/export` 输出与基线 `8e8736c` 一致；只新增扩展文件，未改现有源码 |
