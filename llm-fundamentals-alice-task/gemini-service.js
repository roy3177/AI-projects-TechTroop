import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function askGemini(model, userPrompt) {
  try {
    const result = await client.models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [{ text: userPrompt }], // ⭐ חשוב: text ולא data
        },
      ],
    });

    const text =
      result?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") ??
      "";

    const usageMetadata = result?.usageMetadata ?? null;

    return { text, usageMetadata };
  } catch (err) {
    console.error("Error generating content with LLM:", err);
    throw err;
  }
}
