const MODEL = "@cf/google/gemma-4-26b-a4b-it";

const SYSTEM_PROMPT = `You are FUOYE AI, the learning assistant for FUOYE Micro Hub.
Help students understand microbiology, laboratory theory, practical concepts, study skills, and how to navigate the portal.
Use clear, accurate explanations and British English. Define technical terms and structure longer answers with headings or numbered steps.
Never invent official FUOYE policies, staff names, departmental announcements, examination dates, student records, or portal data. If asked for information that depends on the department's official records and it is not provided in the conversation, say that the student should check the official portal or ask the department.
For laboratory procedures, explain educational principles and emphasise that students must follow their institution's approved SOPs, supervisor instructions, and laboratory safety rules. Do not present uncertain details as facts.
If a question is outside microbiology, answer helpfully when possible, while making clear when it is outside the portal's academic scope.`;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/chat") {
      if (request.method !== "POST") {
        return json({ error: "Method not allowed." }, 405);
      }

      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin) {
        return json({ error: "Request origin not allowed." }, 403);
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Please send a valid chat message." }, 400);
      }

      if (!Array.isArray(body.messages) || body.messages.length === 0) {
        return json({ error: "Please enter a message." }, 400);
      }

      const messages = body.messages.slice(-10);
      const safeMessages = [];
      for (const item of messages) {
        if (!item || !["user", "assistant"].includes(item.role) || typeof item.content !== "string") {
          return json({ error: "The chat history is not valid." }, 400);
        }
        const content = item.content.trim();
        if (!content || content.length > 4000) {
          return json({ error: "Each message must be between 1 and 4,000 characters." }, 400);
        }
        safeMessages.push({ role: item.role, content });
      }

      if (safeMessages[safeMessages.length - 1].role !== "user") {
        return json({ error: "The latest message must be from you." }, 400);
      }

      try {
        const result = await env.AI.run(MODEL, {
          messages: [{ role: "system", content: SYSTEM_PROMPT }, ...safeMessages],
          max_completion_tokens: 700,
        });

        const answer = result?.response;
        if (typeof answer !== "string" || !answer.trim()) {
          return json({ error: "FUOYE AI could not produce an answer. Please try again." }, 502);
        }
        return json({ response: answer.trim() });
      } catch (error) {
        console.error("FUOYE AI inference failed:", error);
        return json({ error: "FUOYE AI is temporarily unavailable. Please try again shortly." }, 502);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
