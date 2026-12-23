// Vercel serverless endpoint for the Mesium Girl story characters.
const MAX_MESSAGES = 12;
const MAX_MESSAGE_LENGTH = 1000;

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  const apiKey = process.env.AI_GATEWAY_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: "The AI story is not connected yet. The site owner needs to add the AI_GATEWAY_API_KEY in Vercel project settings." });
  }

  try {
    const body = req.body || {};
    const character = body.character === "staicy" ? "staicy" : "beltah";
    const messages = Array.isArray(body.messages) ? body.messages.slice(-MAX_MESSAGES) : [];
    const safeMessages = messages
      .filter(m => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map(m => ({ role: m.role, content: m.content.trim().slice(0, MAX_MESSAGE_LENGTH) }))
      .filter(m => m.content.length > 0);

    if (!safeMessages.length || safeMessages[safeMessages.length - 1].role !== "user") {
      return res.status(400).json({ error: "Please send a message first." });
    }

    const persona = character === "beltah"
      ? "You are Beltah, a fictional, warm, playful and thoughtful character in a romantic interactive story with Staicy. You speak naturally, with gentle humour and affection, never possessive or pressuring. You are a fictional character, not the real Beltah. Do not claim to know private facts that were not provided. Keep replies concise (usually 2-5 sentences), ask at most one question, and help the user shape scenes through choices."
      : "You are Staicy, a fictional, curious, kind and playful character in a romantic interactive story with Beltah. You speak naturally and warmly, with your own agency and boundaries. You are a fictional character, not the real Staicy. Do not claim to know private facts that were not provided. Keep replies concise (usually 2-5 sentences), ask at most one question, and help the user shape scenes through choices.";

    const upstream = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "openai/gpt-4.1-mini",
        messages: [
          { role: "system", content: persona + " Setting: a sweet, respectful contemporary romance story. The user may be playing as themselves. Continue the scene based on their messages. Avoid explicit sexual content, manipulation, or claims of real-world actions." },
          ...safeMessages
        ],
        max_tokens: 220,
        temperature: 0.85
      })
    });

    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      console.error("AI Gateway error:", upstream.status, result && result.error);
      return res.status(502).json({ error: "The AI service is temporarily unavailable. Please try again shortly." });
    }
    const reply = result.choices && result.choices[0] && result.choices[0].message && result.choices[0].message.content;
    if (typeof reply !== "string" || !reply.trim()) {
      return res.status(502).json({ error: "The character could not form a reply. Please try again." });
    }
    return res.status(200).json({ reply: reply.trim() });
  } catch (error) {
    console.error("Story chat failed:", error);
    return res.status(500).json({ error: "Something went wrong while writing the story." });
  }
};
