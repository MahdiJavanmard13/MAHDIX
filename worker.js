const DEFAULT_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const SYSTEM_PROMPT = "You are MAHDIX, a helpful, accurate, friendly AI assistant. Reply in the user's language. For Persian, use clear natural Persian. Be honest about uncertainty and never claim to have performed actions you have not performed.";

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

function allowedOrigin(request, env) {
  const origin = request.headers.get("Origin");
  if (!origin) return null;
  const configured = (env.ALLOWED_ORIGINS || "http://localhost:8788,http://127.0.0.1:8788")
    .split(",").map((item) => item.trim()).filter(Boolean);
  return configured.includes(origin) ? origin : false;
}

function corsHeaders(origin) {
  if (!origin) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function normalizeMessages(body) {
  const input = Array.isArray(body.messages) ? body.messages : [];
  const history = input
    .filter((item) => item && (item.role === "user" || item.role === "assistant") && typeof item.content === "string")
    .slice(-12)
    .map((item) => ({ role: item.role, content: item.content.slice(0, 4000) }));

  if (typeof body.message === "string" && body.message.trim()) {
    history.push({ role: "user", content: body.message.trim().slice(0, 4000) });
  }
  return history;
}

async function runWorkersAI(env, messages) {
  if (!env.AI || typeof env.AI.run !== "function") {
    throw new Error("Workers AI binding is missing. Configure the AI binding and redeploy.");
  }

  const model = env.MODEL_NAME || DEFAULT_MODEL;
  const result = await env.AI.run(model, {
    messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
    max_tokens: 900,
  });

  const reply = typeof result?.response === "string"
    ? result.response
    : typeof result?.result?.response === "string"
      ? result.result.response
      : null;

  if (!reply) throw new Error("The model returned an unexpected response.");
  return reply;
}

async function generateReply(env, messages) {
  const provider = env.MODEL_PROVIDER || "workers-ai";

  // Provider adapters keep the API stable when MAHDIX adds other model providers.
  if (provider === "workers-ai") return runWorkersAI(env, messages);

  throw new Error("The configured model provider is not supported yet.");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = allowedOrigin(request, env);

    if (origin === false) return json({ error: "Origin is not allowed." }, 403);

    const cors = corsHeaders(origin);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: { ...cors, "Access-Control-Max-Age": "86400" },
      });
    }

    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, service: "MAHDIX API", provider: env.MODEL_PROVIDER || "workers-ai" }, 200, cors);
    }

    if (request.method !== "POST" || url.pathname !== "/api/chat") {
      return json({ error: "Not found." }, 404, cors);
    }

    const contentType = request.headers.get("Content-Type") || "";
    if (!contentType.toLowerCase().includes("application/json")) {
      return json({ error: "Content-Type must be application/json." }, 415, cors);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Invalid JSON body." }, 400, cors);
    }

    const messages = normalizeMessages(body || {});
    if (!messages.length || messages[messages.length - 1].role !== "user") {
      return json({ error: "A non-empty user message is required." }, 400, cors);
    }

    try {
      const reply = await generateReply(env, messages);
      return json({ reply, model: env.MODEL_NAME || DEFAULT_MODEL }, 200, cors);
    } catch (error) {
      console.error(JSON.stringify({
        event: "mahdix_ai_error",
        message: error instanceof Error ? error.message : "Unknown error",
      }));
      return json({ error: "MAHDIX could not generate a response. Please try again later." }, 502, cors);
    }
  },
};
