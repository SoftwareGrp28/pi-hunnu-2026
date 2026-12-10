# 实践 06 需求分析：会话导出为 Markdown

**小组**：SoftwareGrp28（第 28 组，3 人）
**仓库**：<https://github.com/SoftwareGrp28/pi-hunnu-2026>
**基线提交**：`c3cc91632d0a1950fb122605b190233f2aa0006e`（与远程 `main` 一致，工作区干净）
**课程版 Pi**：`1.5.2`，按实践 03 方式从源码启动 `.\pi-test.ps1`

---

## 一、现状分析

**场景**：把一次 Pi 会话整理进实验报告或 PR 描述的 Markdown 文档，需要能直接读、直接贴的文本。

| 用户想完成什么 | 原版如何操作，实际结果是什么 | 还缺什么 |
| --- | --- | --- |
| 把会话贴进 Markdown 报告 | `/export report.md`。实测命令不报错、提示 `Session exported to: report.md`，但文件以 `<!DOCTYPE html>` 开头，是 319,880 字节的 HTML | 后缀写 `.md` 也走 HTML 分支，拿到的是网页源码，编辑器里没法读 |
| 留档后翻看上下文 | `/export`（无参数）→ `session-*.html`，浏览器打开排版完整 | 能用，但要放进文档只能手工挑段落复制 |
| 机器二次处理 | `/export out.jsonl` → 6 条 NDJSON、26,182 字节 | 结构化但不可读 |
| 是否已有等价能力 | `docs/slash-commands.md:38`、`docs/sessions.md:72`、`docs/usage.md:80` 三处只写 HTML / JSONL；`interactive-mode.ts:6708` 只有 `endsWith(".jsonl")` 一个分支 | 确认没有 Markdown 导出；`/session` 只出统计，`/copy` 只复制最后一条回答 |

**结论**：现有 `/export` 覆盖了“看”和“机器读”，没覆盖“人写文档”。需求是给同一条命令补一个 `.md` 出口，不新造概念。

**复现提示**：`packages/ai/src/providers/data/` 被 gitignore，直接 `npm run build` 会去连 `models.dev` 并超时失败。先 `cd packages/ai && node catalog/generate.ts --strict --data-only` 生成模型数据，再用 `.\pi-test.ps1` 从源码运行即可，全程不需要构建。

---

## 二、需求描述

- **谁**：要把 Pi 会话写进文档的学生和开发者。
- **场景**：一次含提问、工具调用、代码块回答的会话结束后，整理成报告的一节。
- **怎么触发**：会话里执行 `/export-md report.md`。
- **用户看到什么**：状态行提示 `Exported to: <绝对路径>`；文件内容依次是
  1. 头部几行元信息（会话 ID、时间、工作目录、模型、累计用量）；
  2. 按时间顺序的消息：用户消息原样，助手回答保留 Markdown（代码块、列表不乱），工具调用压成一行 `- read src/a.ts — ok`；
  3. 结尾一行 `由 pi 1.5.2 /export-md 生成`。
- **范围**：单文件、只读导出。不做图片内联、样式、会话摘要、脱敏、上传。

**做小做少的理由**：一个扩展文件即可，不改课程版源码，不用重新构建，升级课程版无冲突；演示只要一条命令加一个文件。

---

## 三、实现思路

**只走扩展，不改核心。** 在 `.pi/extensions/export-markdown.ts` 里：

```ts
pi.registerCommand("export-md", {
  description: "Export session as Markdown",
  handler: async (args, ctx) => {
    const entries = ctx.sessionManager.getBranch();
    const md = renderMarkdown(entries, metaFrom(ctx));   // 纯函数，100 行以内
    await writeFile(resolve(args || "session.md"), md);
    ctx.ui.notify(`Exported to: ${path}`, "info");
  },
});
```

接口来自 `docs/extensions.md:1203`（`ctx.sessionManager.getBranch()`）与 `:1737`（`pi.registerCommand`）。项目级扩展放在 `.pi/extensions/` 会被自动加载，启动时 `[Extensions] project` 里能看到。

### 三人分工

| 人 | 负责 | 产出 | 依赖 |
| --- | --- | --- | --- |
| 甲 | `renderMarkdown(entries, meta)`：条目分类、工具摘要格式、代码块转义、工具输出截断到 500 字符 | 一个纯函数 + 3 个单测用例（提问 / 工具调用 / 空会话） | 无，先动 |
| 乙 | 命令层：注册 `/export-md`、解析路径参数、默认文件名、写盘、失败时的错误提示 | `export-markdown.ts` 可运行 | 依赖甲的 `renderMarkdown` 签名 |
| 丙 | 验收：按第四节三条用例走一遍、录制演示、更新 Issue 与本文件 | 验收记录 + 演示截图 | 全程并行，最后收口 |

接口就一个：`renderMarkdown(entries, meta) => string`。甲先定好这个签名和返回样例，乙就能用假数据并行开发。

---

## 四、验收条件

| # | 类型 | 操作或输入 | 预期结果 |
| --- | --- | --- | --- |
| 1 | 正常使用 | 会话含 1 条提问 + 1 次 `read` 调用 + 1 段带代码块的回答，执行 `/export-md note.md` | 生成 `note.md`；打开可见元信息、提问、回答、工具摘要；代码块完整；状态行给出绝对路径 |
| 2 | 边界情况 | `/new` 后不提问，直接 `/export-md empty.md` | 生成含标题与「本会话暂无消息」的文件，不报错，不是 0 字节 |
| 3 | 回归 | 分别执行 `/export a.html`、`/export b.jsonl` | 与基线 `c3cc916` 行为一致（网页可打开、JSONL 可被 `/import` 读回）；因为没有改动核心，只需确认扩展加载后这两条路径未受影响 |
