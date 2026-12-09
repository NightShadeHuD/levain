import { build } from "vite";

const result = await build({ configFile: false, logLevel: "error", build: { ssr: "sim/pacing.ts", write: false } });
const entry = result.output.find(chunk => chunk.type === "chunk" && chunk.isEntry);
if (!entry) throw new Error("Could not load the pacing simulator");
const simulator = await import(`data:text/javascript;base64,${Buffer.from(entry.code).toString("base64")}`);
process.exitCode = simulator.printPacing();
