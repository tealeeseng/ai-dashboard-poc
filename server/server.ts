import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { BuiltInAgent, CopilotRuntime } from "@copilotkit/runtime/v2";
import { createCopilotNodeListener } from "@copilotkit/runtime/v2/node";
import { dashboardQuerySchema } from "../src/lib/dashboard";
import { deriveTableFields } from "../src/lib/schema";
import { getDashboardData } from "./queries";
import { buildSystemPrompt } from "./prompt";
import { getTableSchema, TableNotFoundError } from "./schema";
import {
  buildWorksheetQueryRequestSchema,
  getWorksheetData,
} from "./worksheetQueries";

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
  });
  res.end(body);
}

async function readJsonBody(req: IncomingMessage, maxBytes = 65536): Promise<unknown> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new Error("Payload too large");
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw.trim() ? JSON.parse(raw) : {};
}

async function handleDashboard(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  if (req.method !== "GET") {
    res.setHeader("allow", "GET");
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  const parsed = dashboardQuerySchema.safeParse(
    Object.fromEntries(url.searchParams),
  );
  if (!parsed.success) {
    sendJson(res, 400, { error: "Invalid query", issues: parsed.error.issues });
    return;
  }

  const data = await getDashboardData(parsed.data);
  sendJson(res, 200, data);
}

async function handleSchema(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (req.method !== "GET") {
    res.setHeader("allow", "GET");
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  const schema = await getTableSchema();
  sendJson(res, 200, schema);
}

async function handleWorksheet(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (req.method !== "POST") {
    res.setHeader("allow", "POST");
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  let rawBody: unknown;
  try {
    rawBody = await readJsonBody(req);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid JSON body";
    sendJson(res, 400, { error: msg });
    return;
  }

  const fields = deriveTableFields(await getTableSchema());
  const parsed = buildWorksheetQueryRequestSchema(fields).safeParse(rawBody);
  if (!parsed.success) {
    sendJson(res, 400, { error: "Invalid worksheet query", issues: parsed.error.issues });
    return;
  }

  const data = await getWorksheetData(parsed.data, fields);
  sendJson(res, 200, data);
}

export async function startServer(): Promise<void> {
  const model = process.env.COPILOT_MODEL ?? "openai:gpt-6-luna";
  let prompt = buildSystemPrompt();
  try {
    prompt = buildSystemPrompt(deriveTableFields(await getTableSchema()));
  } catch (error) {
    console.error("Could not introspect table schema for the system prompt:", error);
  }
  const runtime = new CopilotRuntime({
    agents: {
      default: new BuiltInAgent({ model, prompt, maxSteps: 4 }),
    },
  });

  const copilot = createCopilotNodeListener({
    runtime,
    basePath: "/api/copilotkit",
  });

  const server = createServer((req, res) => {
    void (async () => {
      try {
        const url = new URL(
          req.url ?? "/",
          `http://${req.headers.host ?? "localhost"}`,
        );

        if (url.pathname === "/api/copilotkit" || url.pathname.startsWith("/api/copilotkit/")) {
          await copilot(req, res);
          return;
        }
        if (url.pathname === "/api/schema") {
          await handleSchema(req, res);
          return;
        }
        if (url.pathname === "/api/dashboard") {
          await handleDashboard(req, res, url);
          return;
        }
        if (url.pathname === "/api/worksheet") {
          await handleWorksheet(req, res);
          return;
        }
        sendJson(res, 404, { error: "Not found" });
      } catch (error) {
        if (error instanceof TableNotFoundError) {
          if (!res.headersSent) sendJson(res, 404, { error: error.message });
          else res.end();
          return;
        }
        console.error("Request failed:", error);
        if (!res.headersSent) sendJson(res, 500, { error: "Internal server error" });
        else res.end();
      }
    })();
  });

  const port = Number(process.env.PORT ?? "8200");
  server.listen(port, () => {
    console.log(`Runtime listening on http://localhost:${port} (model: ${model})`);
  });
}
