import { exec } from "child_process";
import { promisify } from "util";
import { resolve, relative } from "path";
import type { SessionEntry } from "@earendil-works/pi-coding-agent";

const execAsync = promisify(exec);

// 统计会话中 write/edit 工具触达的文件，并将路径统一为绝对路径。
export function collectChangedFiles(entries: SessionEntry[]): Map<string, { writes: number; edits: number }> {
  const map = new Map<string, { writes: number; edits: number }>();
  for (const entry of entries) {
    if (entry.type !== "message" || entry.message.role !== "assistant") continue;
    for (const block of entry.message.content) {
      if (block.type !== "toolCall" || (block.name !== "write" && block.name !== "edit")) continue;
      // 工具参数来自会话中的模型输出，只接受字符串路径。
      const toolPath = block.arguments.path;
      if (typeof toolPath !== "string" || toolPath.length === 0) continue;
      const absPath = resolve(process.cwd(), toolPath);
      const current = map.get(absPath) ?? { writes: 0, edits: 0 };
      if (block.name === "write") current.writes++;
      else current.edits++;
      map.set(absPath, current);
    }
  }
  return map;
}

export default function registerSessionChanges(pi: any) {
  pi.registerCommand("changes", {
    description: "List files written or edited in this session",
    handler: async (_args: string, ctx: any) => {
      const entries = ctx.sessionManager.getBranch();
      const files = collectChangedFiles(entries);

      if (files.size === 0) {
        ctx.ui.notify("本次会话还没有修改文件（仅统计 write/edit）", "info");
        return;
      }

      const lines: string[] = [];
      lines.push(`本次会话修改 ${files.size} 个文件：`);

      for (const [filePath, stats] of files.entries()) {
        const relPath = relative(process.cwd(), filePath) || filePath;
        let status = "?";
        let diffStat = "";

        try {
          // 查询 git 状态
          const { stdout: statusOut } = await execAsync(`git status --porcelain -- "${relPath}"`);
          if (statusOut.trim().startsWith("??") || statusOut.trim().startsWith("A")) {
            status = "A";
          } else if (statusOut.trim().length > 0) {
            status = "M";
          }

          // 查询行数变化
          const { stdout: numstatOut } = await execAsync(`git diff --numstat -- "${relPath}"`);
          if (numstatOut.trim()) {
            const [added, deleted] = numstatOut.trim().split("\t");
            diffStat = `+${added} -${deleted}`;
          }
        } catch (err) {
          // 非 git 仓库或文件被删除，降级：不显示 git 信息
        }

        const countInfo = [
          stats.writes > 0 ? `write ×${stats.writes}` : "",
          stats.edits > 0 ? `edit ×${stats.edits}` : ""
        ].filter(Boolean).join("  ");

        lines.push(`  ${status} ${relPath.padEnd(20)} ${diffStat.padEnd(12)} ${countInfo}`);
      }

      ctx.ui.notify(lines.join("\n"), "info");
    },
  });
}