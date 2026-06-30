import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import * as fs from 'fs/promises';
import * as path from 'path';

const fileWriterTool = createTool({
  id: "write-file-tool",
  description: "Creates or updates a file on the local file system. Use this to save code, markdown specs, or configuration files.",
  inputSchema: z.object({
    filePath: z.string().describe("The relative path to the file (e.g., src/components/Dashboard.tsx)"),
    content: z.string().describe("The complete file content to write")
  }),
  outputSchema: z.object({
    success: z.boolean(),
    message: z.string()
  }),
  execute: async (inputData) => {
    const { filePath, content } = inputData;
    try {
      const dir = path.dirname(filePath);
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(filePath, content, "utf-8");
      return { success: true, message: `Successfully wrote ${content.length} bytes to ${filePath}` };
    } catch (error) {
      return { success: false, message: `Failed to write file: ${error instanceof Error ? error.message : String(error)}` };
    }
  }
});

export { fileWriterTool };
