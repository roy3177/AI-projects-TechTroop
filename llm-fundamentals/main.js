import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv"; // to read the .env file

dotenv.config();


// Create an instance of the GoogleGenAI class:
const gemini = new GoogleGenAI({}); // initializes the Gemini client and automatically loads the API key from the .env file


// The goal is to sent prompt to LLM (Gemini) and return text as an answer:
const askGemini = async (model, userPrompt) => {

  try {
    const result = await gemini.models.generateContent({
      model,
      contents: userPrompt,
      config: {
        thinkingConfig: {
          thinkingBudget: 0, // Disables thinking
        },
      },
    });

    return result;
  }

  catch (error) {
    console.error("Error generating content with LLM: ", error);
    throw error;
  }

};

// A simple function to determine if the review is positive or negative:
const isPositiveReview = (llmResult) => {
  const text = llmResult.toLowerCase();
  return text.includes("positive");
};


const run = async () => {
  const model = "gemini-2.5-flash";
  const userPrompt = `
  Is the following a positive or negative review?
  "Yeah, this was the *best* book ever-as if."`;

  const response = await askGemini(model, userPrompt);
  const responseText = response.text;
  const usageMetadata = response.usageMetadata;

  console.log("\n---\n");
  console.log(`Input tokens: ${usageMetadata.promptTokenCount}`);
  console.log(`Output tokens: ${usageMetadata.candidatesTokenCount}`);
  console.log("\n---\n");

  if (isPositiveReview(responseText)) {
    console.log("Celebrate.");
  } else {
    console.log("Alert the author!");
  }
};

run();




