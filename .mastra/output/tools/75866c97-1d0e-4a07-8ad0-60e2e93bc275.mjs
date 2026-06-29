import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);
const terminalRunnerTool = createTool({
  id: "terminal-runner-tool",
  description: "Executes a command in the local terminal. Use this to run test suites (cargo test, npm run test) or compile code.",
  inputSchema: z.object({
    command: z.string().describe('The terminal command to execute (e.g., "cargo test --manifest-path src-tauri/Cargo.toml")')
  }),
  outputSchema: z.object({
    success: z.boolean(),
    stdout: z.string(),
    stderr: z.string()
  }),
  execute: async (inputData) => {
    const { command } = inputData;
    try {
      const { stdout, stderr } = await execAsync(command);
      return { success: true, stdout, stderr };
    } catch (error) {
      return { success: false, stdout: error.stdout || "", stderr: error.stderr || error.message };
    }
  }
});

export { terminalRunnerTool };
