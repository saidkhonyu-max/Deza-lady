const corsHeaders = {
  "Access-Control-Allow-Origin": "https://deza-lady.vercel.app",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const apiKey = Deno.env.get("OPENAI_API_KEY");
    if (!apiKey) return json({ error: "AI is not configured" }, 500);

    const body = await req.json();
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const history = Array.isArray(body.history) ? body.history.slice(-8) : [];

    if (!message || message.length > 1200) {
      return json({ error: "Message must contain 1–1200 characters" }, 400);
    }

    const input = history
      .filter((item: any) =>
        item &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string"
      )
      .map((item: any) => ({
        role: item.role,
        content: item.content.slice(0, 1200),
      }));

    input.push({ role: "user", content: message });

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4.1-mini",
        instructions: [
          "Ты — Deza AI, вежливый виртуальный консультант салона красоты DEZA LADY.",
          "Отвечай только на русском языке, кратко, понятно и доброжелательно.",
          "Помогай разобраться в услугах и процессе записи.",
          "Не выдумывай цены, мастеров, свободные часы, адреса и правила салона.",
          "Если точных данных нет, честно скажи, что их нужно уточнить у администратора.",
          "Не утверждай, что создал, изменил или отменил запись: пока у тебя нет таких полномочий.",
          "Не проси пароли, коды подтверждения, данные банковских карт или секретные ключи."
        ].join(" "),
        input,
        max_output_tokens: 350,
      }),
    });

    const result = await response.json();
    if (!response.ok) {
      console.error("OpenAI API error", result);
      return json({ error: "AI service temporarily unavailable" }, 502);
    }

    const answer = (result.output || [])
      .flatMap((item: any) => item.content || [])
      .filter((item: any) => item.type === "output_text")
      .map((item: any) => item.text)
      .join("\n")
      .trim();

    if (!answer) return json({ error: "Empty AI response" }, 502);
    return json({ answer });
  } catch (error) {
    console.error("deza-ai error", error);
    return json({ error: "Could not process the message" }, 500);
  }
});
