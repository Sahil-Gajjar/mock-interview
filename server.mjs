// Local mock interview. Uses the Claude Code login on this computer; no API key.
import http from "node:http";
import fs from "node:fs/promises";
import { createReadStream, existsSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 4400;
const URL_ = `http://localhost:${PORT}`;
const REPORTS = process.env.REPORTS_DIR || path.join(DIR, "reports");
const npmClaude = path.join(process.env.APPDATA || "", "npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe");
const CLAUDE = process.env.CLAUDE_PATH || (existsSync(npmClaude) ? npmClaude : "claude");
const MAX_FOLLOWUPS = 2;

// Only ideas that show the range. Claude chooses the subject and writes a new question every time.
const TOPICS = {
  "Introduction and project": ["introduce yourself and your current work", "explain your main project and your part in it", "explain another project and how its parts connect", "a difficult live issue you fixed", "how you designed role-based access for different users"],
  "JavaScript theory": ["var, let and const", "closures", "hoisting", "this keyword and arrow functions", "== vs ===", "map, filter and reduce", "shallow vs deep copy", "prototypes", "promises and async/await", "event bubbling and delegation", "debounce vs throttle", "variable shadowing and scope chaining", "microtasks vs macrotasks", "setTimeout vs setInterval", "currying and higher-order functions", "Promise.all vs allSettled vs race vs any", "callbacks, callback hell and promises", "call, apply and bind", "spread and rest operators and destructuring", "reduce and its parameters", "coding, explain the approach aloud: check a palindrome or an anagram", "coding, explain the approach aloud: reverse each word in a sentence", "coding, explain the approach aloud: count characters in a string", "coding, explain the approach aloud: remove duplicates and find the second highest number", "coding, explain the approach aloud: flatten a nested array to a given depth", "coding, explain the approach aloud: sort an array without the built-in sort", "coding, explain the approach aloud: find pairs that match a target sum", "coding, explain the approach aloud: prime numbers or the Fibonacci series", "coding, explain the approach aloud: merge two arrays of objects by id", "coding, explain the approach aloud: remove duplicate objects by name", "coding, explain the approach aloud: get all values from a nested object", "coding, explain the approach aloud: find all Mondays in a year"],
  "JavaScript output": ["var or let in a loop with setTimeout", "promise, setTimeout and console.log order", "hoisting", "closures and counters", "this in a method and an arrow function", "object references and copying", "type coercion", "array methods", "variable shadowing", "loose equality quirks such as 10 == [10]", "currying", "call, apply and bind", "spread, rest and destructuring", "Promise.all when one promise fails"],
  "React": ["virtual DOM", "keys in lists", "useEffect, dependencies and cleanup", "useMemo vs useCallback", "useRef vs useState", "what causes re-renders", "state batching", "custom hooks vs higher-order components", "Redux Toolkit and RTK Query", "protected routes by role", "a practical slow page with a large table", "a practical search box that calls an API", "race conditions in API calls", "TypeScript with React props", "React.memo and avoiding re-renders", "adding and removing event listeners in useEffect", "useReducer vs useState", "refs and forwardRef", "props drilling and how to avoid it", "passing data from child to parent", "reconciliation", "error boundaries", "code splitting with React.lazy and Suspense", "React Query and server data", "one-way data flow", "supporting multiple themes", "a practical debounced input", "a practical counter from 0 to 25 with cleanup", "a practical searchable user list from an API"],
  "Node.js and Express": ["event loop", "blocking vs non-blocking", "streams for big files", "cluster vs worker threads", "middleware", "error handling", "JWT login flow and refresh tokens", "role-based access in an API", "REST design and status codes", "input validation and API security", "a practical slow API", "CORS", "libuv and non-blocking I/O", "child processes and fork", "a practical role-based access middleware that checks path and read or write permission", "Axios interceptors", "WebSockets vs webhooks", "message queues and Kafka basics", "git merge vs rebase vs squash"],
  "MongoDB": ["embedding vs referencing", "indexes", "aggregation pipeline", "populate vs lookup", "pagination on a big collection", "transactions", "schema design for online orders", "MongoDB vs PostgreSQL", "PostgreSQL question, not MongoDB: SQL joins", "PostgreSQL question, not MongoDB: a SQL self-join to find employees who are managers", "what an ORM is and when to use one"],
  "AWS": ["deploying a Node app on EC2", "what S3 is and why not store files on the server", "presigned URLs for uploads", "security groups", "keeping a Node app running with PM2 and Nginx", "IAM roles vs access keys", "Lambda with SNS for notifications"],
};

const sample = (list, n) => list.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]);
const makePlan = () => Object.entries(TOPICS).map(([area, list]) => ({ area, ideas: sample(list, 4) }));

function askClaude(promptFile, input, { model, timeout }) {
  return new Promise((resolve, reject) => {
    const args = ["-p", "--model", model, "--tools", "", "--safe-mode", "--no-session-persistence",
      "--system-prompt-file", path.join(DIR, promptFile), "--output-format", "json"];
    const child = spawn(CLAUDE, args, { cwd: DIR, windowsHide: true });
    let out = "", err = "";
    const timer = setTimeout(() => { child.kill(); reject(new Error("Claude took too long to answer.")); }, timeout);
    child.stdout.setEncoding("utf8").on("data", (d) => (out += d));
    child.stderr.setEncoding("utf8").on("data", (d) => (err += d));
    child.stdin.on("error", () => {});
    child.on("error", () => { clearTimeout(timer); reject(new Error("Claude Code could not be started.")); });
    child.on("close", () => {
      clearTimeout(timer);
      try {
        const reply = JSON.parse(out);
        if (reply.is_error) throw new Error(String(reply.result || "Claude returned an error."));
        const text = String(reply.result);
        resolve(JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)));
      } catch (e) {
        console.error("Claude problem:", e.message, err.slice(0, 500));
        reject(e instanceof SyntaxError ? new Error("Claude's reply could not be read.") : e);
      }
    });
    child.stdin.end(input);
  });
}

async function withRetry(fn) {
  try { return await fn(); } catch { return fn(); }
}

async function askedBefore(area) {
  try {
    const files = (await fs.readdir(REPORTS)).filter((f) => f.endsWith(".json")).sort().slice(-40);
    const all = await Promise.all(files.map(async (f) => JSON.parse(await fs.readFile(path.join(REPORTS, f), "utf8"))));
    return all.flatMap((r) => r.turns.filter((t) => t.area === area).map((t) => t.question + (t.code ? ` [code: ${t.code}]` : ""))).slice(-40);
  } catch { return []; }
}

const transcript = (turns) => turns.map((t, i) =>
  `Question ${i + 1} [${t.area}${t.kind === "followup" ? ", follow-up" : ""}]: ${t.question}\n${t.code ? `Code:\n${t.code}\n` : ""}Answer: ${t.answer || (t.missed ? "(NOT HEARD: technical problem)" : "(no answer)")}`).join("\n\n");

async function next({ plan, turns, secondsLeft }) {
  const last = turns.at(-1);
  const slot = last ? last.slot + 1 : 0;
  const followups = turns.filter((t) => t.kind === "followup").length;
  const canFollow = Boolean(last?.answer) && last.kind === "question" && followups < MAX_FOLLOWUPS && secondsLeft > 60;
  const canNext = slot < plan.length && secondsLeft > 30;
  if (!canNext && !canFollow) return { action: "end" };

  const resume = await fs.readFile(path.join(DIR, "resume.md"), "utf8");
  const avoid = canNext ? await askedBefore(plan[slot].area) : [];
  const prompt = [
    `Resume:\n${resume}`,
    turns.length ? `Interview so far:\n${transcript(turns)}` : "The interview is just starting. The greeting was already said.",
    avoid.length ? `Already asked in earlier interviews. The next question must be on a different subject from all of these, not the same thing in new words:\n- ${avoid.join("\n- ")}` : "",
    canNext ? `Next topic: ${plan[slot].area}. Choose the exact subject yourself and write a new question. Ideas that show the range, you may go beyond them: ${plan[slot].ideas.join("; ")}.${plan[slot].area === "JavaScript output" ? " Show new code, and ask what it prints and the logic behind it, step by step." : ""}` : `There is no next topic. If no follow-up is needed, reply {"action":"end","say":"","code":""}.`,
    canFollow ? "A follow-up is allowed." : `A follow-up is NOT allowed. Use "next".`,
  ].filter(Boolean).join("\n\n");

  const r = await withRetry(async () => {
    const reply = await askClaude("interviewer.md", prompt, { model: "haiku", timeout: 40000 });
    if (reply.action !== "end" && !String(reply.say || "").trim()) throw new Error("Empty question.");
    return reply;
  });
  if (r.action === "end" && !canNext) return { action: "end" };
  const isFollow = canFollow && (r.action === "followup" || !canNext);
  const s = isFollow ? last.slot : slot;
  return { action: "ask", kind: isFollow ? "followup" : "question", slot: s, area: plan[s].area, question: String(r.say).trim(), code: String(r.code || (isFollow && last.code) || "").trim() };
}

function toMarkdown({ date, turns, report: r }) {
  const out = [`# Mock interview, ${date}`, `**Overall: ${r.overall}/10**`, r.summary, "## What went well", ...(r.strengths || []).map((s) => `- ${s}`), "## Question by question"];
  turns.forEach((t, i) => {
    const it = r.items?.find((x) => x.n === i + 1) || {};
    out.push(`### ${i + 1}. ${t.question}`, t.code ? "```js\n" + t.code + "\n```" : "", `**Score:** ${it.score ?? "-"}/10`, `**Your words:** ${t.answer || (t.missed ? "(not heard because of a technical problem, so not scored)" : "(no answer)")}`,
      it.right ? `**Right:** ${it.right}` : "", it.wrong?.length ? `**To fix:**\n${it.wrong.map((w) => `- ${w}`).join("\n")}` : "", `**Better answer:**\n> ${it.better ?? ""}`, it.remember ? `**Remember:** ${it.remember}` : "");
  });
  out.push("## Practise next", ...(r.practise || []).map((p) => `- **${p.topic}:** ${p.action}`));
  return out.filter(Boolean).join("\n\n") + "\n";
}

async function report({ id, turns }) {
  if (!turns.length) throw new Error("There are no answers to review.");
  const safeId = /^[\dT-]{10,30}$/.test(id) ? id : new Date().toISOString().slice(0, 19).replaceAll(":", "-");
  const file = path.join(REPORTS, safeId);
  await fs.mkdir(REPORTS, { recursive: true });
  await fs.writeFile(`${file}.json`, JSON.stringify({ date: safeId, turns }, null, 2)); // answers are safe even if the review fails
  const resume = await fs.readFile(path.join(DIR, "resume.md"), "utf8");
  const result = await withRetry(async () => {
    const r = await askClaude("reviewer.md", `Resume:\n${resume}\n\nTranscript:\n${transcript(turns)}`, { model: "sonnet", timeout: 240000 });
    if (!Array.isArray(r.items) || r.items.length !== turns.length) throw new Error("The report was incomplete.");
    return r;
  });
  const saved = { date: safeId, turns, report: result };
  const markdown = toMarkdown(saved);
  await fs.writeFile(`${file}.json`, JSON.stringify(saved, null, 2));
  await fs.writeFile(`${file}.md`, markdown);
  return { report: result, markdown, file: `${file}.md` };
}

async function pastReports() {
  const names = (await fs.readdir(REPORTS).catch(() => [])).filter((f) => f.endsWith(".json")).sort().reverse().slice(0, 8);
  const all = await Promise.all(names.map(async (f) => {
    try {
      const saved = JSON.parse(await fs.readFile(path.join(REPORTS, f), "utf8"));
      return saved.report && { ...saved, markdown: toMarkdown(saved), file: path.join(REPORTS, f.replace(/json$/, "md")) };
    } catch { return null; }
  }));
  return { reports: all.filter(Boolean) };
}

async function readJson(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 300000) throw new Error("Too much text.");
  }
  return JSON.parse(body);
}

const routes = { "/api/plan": async () => ({ plan: makePlan() }), "/api/next": next, "/api/report": report, "/api/reports": pastReports };

const server = http.createServer(async (req, res) => {
  const send = (code, data) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(data)); };
  // Only this page may use the server, so other websites can't spend the Claude plan.
  if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(req.headers.host)) return send(403, { error: "Not allowed" });
  if (req.method === "GET" && req.url === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    return res.end(await fs.readFile(path.join(DIR, "index.html")));
  }
  if (req.method === "GET" && req.url === "/interviewer.mp4") {
    res.writeHead(200, { "Content-Type": "video/mp4", "Cache-Control": "max-age=86400" });
    return createReadStream(path.join(DIR, "interviewer.mp4")).on("error", () => res.destroy()).pipe(res);
  }
  const handler = req.method === "POST" && routes[req.url];
  if (!handler) return send(404, { error: "Not found" });
  if (!req.headers["content-type"]?.startsWith("application/json")) return send(415, { error: "JSON only" });
  try { send(200, await handler(await readJson(req))); }
  catch (e) { console.error(req.url, e.message); send(500, { error: e.message }); }
});

function openBrowser() {
  if (process.env.NO_OPEN) return;
  spawn("cmd", ["/c", "start", "chrome", URL_], { windowsHide: true, stdio: "ignore" }).on("error", () => {});
}
server.on("error", (e) => {
  if (e.code !== "EADDRINUSE") throw e;
  console.log(`Port ${PORT} is already in use. If the interview is already running, open ${URL_}`);
  openBrowser();
});
server.listen(PORT, "127.0.0.1", () => {
  console.log(`Mock interview is ready: ${URL_}\nKeep this window open. Close it to stop.`);
  openBrowser();
});
