import { writeFile } from "fs/promises";
import { resolve } from "path";

export default function registerExportMarkdown(pi: any) {
  pi.registerCommand("export-md", {
    description: "Export current session to a Markdown file",
    handler: async (args: string, ctx: any) => {
      // 1. 获取文件名，如果没有传参数，默认叫 session.md
      const filename = args.trim() || "session.md";
      // 2. 计算绝对路径
      const targetPath = resolve(process.cwd(), filename);
      
      const entries = ctx.sessionManager.getBranch(); 
      
      // ==========================================
      // 
      // 现在先用占位符内容，验证写盘和命令注册是否成功
      const mdContent = `# Pi Session Export\n\n- 消息数量: ${entries.length}\n- 导出时间: ${new Date().toLocaleString()}\n\n(此部分等待甲实现具体的 Markdown 渲染)`;

      try {
        // 4. 把内容写入文件
        await writeFile(targetPath, mdContent, "utf-8");
        // 5. 在界面提示成功
        ctx.ui.notify(`Exported to: ${targetPath}`, "info");
      } catch (err: any) {
        // 6. 捕获错误并提示
        ctx.ui.notify(`Export failed: ${err.message}`, "error");
      }
    },
  });
}