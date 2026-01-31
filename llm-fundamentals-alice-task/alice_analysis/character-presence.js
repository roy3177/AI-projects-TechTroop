import { CHAPTER_1_TEXT } from "./alice-ch1.js";
import { askGemini } from "../gemini-service.js";
import fs from "fs";
import path from "path";

function safeJsonParse(raw) {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "");

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("LLM did not return JSON object");
  }

  return JSON.parse(cleaned.slice(start, end + 1));
}

async function analyzeCharacterPresence() {
  const model = "gemini-2.5-flash";
  const characters = ["alice", "rabbit", "cat", "sister"];
  const chapterText = CHAPTER_1_TEXT;

  const userPrompt = `
You are given a chapter from Alice in Wonderland.

Task:
Count how many times each character appears in the text as a whole word (case-insensitive).
Characters: ${characters.join(", ")}

Rules:
- Return ONLY valid JSON.
- Use double quotes for ALL keys and ALL string values.
- No trailing commas.
- Output must start with "{" and end with "}".

- JSON shape:
{
  "totalMentions": number,
  "distribution": [
    { "character": string, "count": number, "percentage": number }
  ]
}
- percentage is (count / totalMentions) * 100, rounded to 2 decimals.

Chapter text:
"""${chapterText}"""
`;

  const response = await askGemini(model, userPrompt);
  const llmText = response.text;

  console.log("LLM RAW:\n", llmText);
  const parsed = safeJsonParse(llmText);

  const outPath = path.join(
    process.cwd(),
    "alice_analysis",
    "character_presence_distribution.txt"
  );

  const lines = [];
  lines.push("Character Presence Distribution");
  lines.push("================================");
  lines.push(`TOTAL_MENTIONS=${parsed.totalMentions}`);
  lines.push("");

  parsed.distribution.forEach((r, i) => {
    lines.push(
      `${i + 1}) ${String(r.character).toUpperCase().padEnd(7)}: ${String(r.count).padEnd(4)} (${Number(r.percentage).toFixed(2)}%)`
    );
  });

  fs.writeFileSync(outPath, lines.join("\n"), "utf8");
  console.log(" Wrote:", outPath);
}

analyzeCharacterPresence().catch(console.error);
