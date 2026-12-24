import { resolve } from "node:path";
import type { AssistantMessage } from "@earendil-works/pi-ai/compat";
import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { describe, expect, it } from "vitest";
import { collectChangedFiles } from "../../../.pi/extensions/session-changes.ts";

type ToolCallInput = {
	name: "write" | "edit" | "read";
	path: string;
};

function assistantEntry(toolCalls: ToolCallInput[]): SessionEntry {
	const message: AssistantMessage = {
		role: "assistant",
		content: toolCalls.map((toolCall, index) => ({
			type: "toolCall",
			id: `tool-${index}`,
			name: toolCall.name,
			arguments: { path: toolCall.path },
		})),
		api: "anthropic-messages",
		provider: "anthropic",
		model: "mock",
		usage: {
			input: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 0,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		stopReason: "stop",
		timestamp: 0,
	};

	return {
		type: "message",
		id: "entry",
		parentId: null,
		timestamp: "2026-01-01T00:00:00.000Z",
		message,
	};
}

describe("collectChangedFiles", () => {
	it("只统计 write 并返回绝对路径", () => {
		const files = collectChangedFiles([assistantEntry([{ name: "write", path: "docs/new.md" }])]);

		expect(files).toEqual(new Map([[resolve("docs/new.md"), { writes: 1, edits: 0 }]]));
	});

	it("同一文件的多次 edit 会归一去重并累加", () => {
		const files = collectChangedFiles([
			assistantEntry([{ name: "edit", path: "src/a.ts" }]),
			assistantEntry([{ name: "edit", path: resolve("src/a.ts") }]),
		]);

		expect(files).toEqual(new Map([[resolve("src/a.ts"), { writes: 0, edits: 2 }]]));
	});

	it("只读工具不计入文件列表", () => {
		const files = collectChangedFiles([assistantEntry([{ name: "read", path: "src/a.ts" }])]);

		expect(files).toEqual(new Map());
	});

	it("空会话返回空 Map", () => {
		expect(collectChangedFiles([])).toEqual(new Map());
	});
});
