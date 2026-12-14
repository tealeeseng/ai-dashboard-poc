import { loadEnv } from "./env";

loadEnv();

// Dynamic import is load-bearing: static imports hoist, so the module graph
// would read DATABASE_URL and provider keys before loadEnv() ran.
const { startServer } = await import("./server");

await startServer();
