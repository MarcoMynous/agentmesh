import { z } from "zod";

const WorkerEnvSchema = z.object({
  WORKER_PORT: z.coerce.number().int().min(1).max(65535).default(4100),
  WORKER_INTERNAL_SECRET: z.string().min(16).optional(),
  DATABASE_URL: z.string().optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export type WorkerConfig = z.infer<typeof WorkerEnvSchema>;

export function loadWorkerConfig(env: NodeJS.ProcessEnv = process.env): WorkerConfig {
  const parsed = WorkerEnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid worker environment configuration: ${parsed.error.message}`);
  }
  return parsed.data;
}

export function logJson(
  level: "info" | "warn" | "error",
  message: string,
  meta?: Record<string, unknown>
): void {
  const entry = {
    timestamp: new Date().toISOString(),
    service: "agentmesh-worker",
    level,
    message,
    ...(meta ?? {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else {
    console.log(line);
  }
}
