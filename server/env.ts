import { loadEnvFile } from "node:process";

/** Load the same env files the Vite app uses, for the standalone runtime server. */
export function loadEnv(): void {
  for (const file of [".env.local", ".env"]) {
    try {
      loadEnvFile(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
}
