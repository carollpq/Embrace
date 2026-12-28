import { z } from "zod";
import { getModel } from "@/utils/geminiClient";
import { isCrisisMessage } from "@/utils/crisisDetector";
import { verifyRequest } from "@/utils/auth/verifyRequest";
import { chatRules, isRateLimited } from "@/utils/auth/rateLimit";

const MAX_HISTORY_MESSAGES = 40;
const MAX_MESSAGE_LENGTH = 4000;

const traitSchema = z.number().min(0).max(1);

const chatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["system", "user", "assistant"]),
        content: z.string(),
      })
    )
    .min(1),
  selectedPersona: z.enum(["Jenna", "Marcus"]),
  customTraits: z
    .object({
      empathy: traitSchema,
      warmth: traitSchema,
      supportStyle: traitSchema,
      energy: traitSchema,
      directness: traitSchema,
    })
    .nullish(),
  mood: z.enum(["Anxious", "Sad", "Angry", "Happy", "Stressed", "Neutral"]).optional(),
});

const jsonError = (error: string, status: number) => Response.json({ error }, { status });

const generationConfig = {
  temperature: 0.5,
  topP: 0.95,
  topK: 20,
  maxOutputTokens: 500,
};

// Handle POST requests
export async function POST(req: Request) {
  try {
    const session = await verifyRequest();
    if (!session) return jsonError("Unauthorized", 401);

    const parsed = chatRequestSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid payload", 400);

    const { messages, selectedPersona, customTraits, mood } = parsed.data;
    const userMessage = messages[messages.length - 1].content || "Hello";

    // ✅ Crisis message check before calling Gemini
    if (isCrisisMessage(userMessage)) {
      const crisisResponse = `
It sounds like you're going through something really heavy. You're not alone, and support is available. 💛

If you're in Malaysia, here are people you can talk to:
- Befrienders KL: 03-7627 2929 (24/7, free, confidential)
- Naluri (General Mental Health Support): 0384081748
- MIASA (Mental Illness Awareness): 1800 180 066 or WhatsApp 03-9765 6088
- WAO (Domestic Violence Support): 03-3000 8858 or WhatsApp 018-988 8058

Please reach out — your well-being matters.

      `.trim();

      return new Response(
        JSON.stringify({
          role: "assistant",
          content: crisisResponse,
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    if (await isRateLimited(chatRules(session.id))) {
      return jsonError("Too many requests", 429);
    }

    const recentMessages = messages.slice(-MAX_HISTORY_MESSAGES);
    const firstUserIndex = recentMessages.findIndex((msg) => msg.role === "user");
    if (firstUserIndex === -1) return jsonError("Invalid payload", 400);

    const chatHistory = recentMessages.slice(firstUserIndex).map((msg) => ({
      role: msg.role === "user" ? "user" : "model",
      parts: [{ text: msg.content.slice(0, MAX_MESSAGE_LENGTH) }],
    }));

    const chatSession = getModel(selectedPersona, customTraits, mood).startChat({
      generationConfig,
      history: chatHistory,
    });

    // Regular Gemini generation
    const result = await chatSession.sendMessage(userMessage.slice(0, MAX_MESSAGE_LENGTH));
    const modelMessage = {
      role: "assistant",
      content: result.response.text(),
    };

    return new Response(JSON.stringify(modelMessage), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error handling POST request:", error);
    return new Response(JSON.stringify({ error: "Internal Server Error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
