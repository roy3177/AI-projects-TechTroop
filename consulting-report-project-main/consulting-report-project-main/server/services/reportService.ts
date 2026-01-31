import { GoogleGenerativeAI } from "@google/generative-ai";
import { SalesforceData } from "../models/SalesforceData.js";
import dotenv from "dotenv";

dotenv.config();

// --- Cache for Bonus Requirement ---
// Dictionary to map "Article Title" -> "Cached Report Content"
const reportCache: Record<string, string> = {};

/**
 * Fetches recent news about the company from the external News API.
 */
async function fetchCompanyNews(companyId: string) {
  try {
    const response = await fetch(`https://news-api.jona-581.workers.dev/?id=${companyId}`);
    if (!response.ok) {
      console.error(`News API failed with status ${response.status}`);
      return null;
    }
    const data = await response.json();
    // The API seems to return an object like { id, title, content, ... }
    // or just the article object directly.
    return data;
  } catch (error) {
    console.error("Error fetching news:", error);
    return null;
  }
}

/**
 * Generates a markdown investment report using Gemini.
 * 
 * @param companyName - Name of the company
 * @param companyId - ID of the company
 * @param reportType - "High-level report" or "Detailed report"
 */
export const generateReportMarkdown = async (
  companyName: string,
  companyId: string,
  reportType: string
): Promise<string> => {
  try {
    // 1. Fetch Financial Data from DB
    // We filter by companyId (which corresponds to 'company_id' column in DB)
    let dbDataInfo = "No database record found for this company.";
    try {
      const companyData = await SalesforceData.findOne({
        where: { companyId: companyId }
      });

      if (companyData) {
        dbDataInfo = JSON.stringify(companyData.toJSON(), null, 2);
      } else {
        console.warn(`No DB data found for companyId: ${companyId}`);
      }
    } catch (dbError) {
      console.error("Database fetch error:", dbError);
      dbDataInfo = "Error connecting to database or fetching data.";
    }

    // 2. Fetch News
    const newsObject = await fetchCompanyNews(companyId);
    let newsString = "No news available.";
    let articleTitle = "";

    if (newsObject) {
      newsString = JSON.stringify(newsObject, null, 2);
      articleTitle = newsObject.title || ""; // Assuming 'title' field exists
    }

    // --- Bonus: Caching Logic ---
    // If we have a valid article title and it's in cache for this report type, return it.
    // The requirement says: "cache the model's output report when you get the same article title"
    if (articleTitle) {
      const cacheKey = `${articleTitle}::${reportType}`;
      if (reportCache[cacheKey]) {
        console.log("Using cached report for:", cacheKey);
        return reportCache[cacheKey];
      }
    }

    // 3. Prepare LLM Prompt
    let promptInstructions = "";
    let formatInstructions = "";

    // Updated comparison: Home.tsx sends "high-level" (lowercase) not "High-level report"
    if (reportType === "high-level") {
      promptInstructions = "Provide a single, concise sentence with a final investment recommendation.";
      formatInstructions = `
## Report Format (Markdown)

**Investment Report: ${companyName}**

**News article title:** ${articleTitle}

**Summary:** [Your single sentence summary here]

**Final Recommendation:** [Invest / Don't Invest / Defer]
`;
    } else {
      // Detailed report
      promptInstructions = "Provide a detailed analysis with separate sections for Executive Summary, Financial Analysis, News Analysis, and a reasoned Recommendation.";
      formatInstructions = `
## Report Format (Markdown)

### Executive Summary
[Detailed summary]

### Financial Analysis
[Analysis of sales, profit, margins from DB data]

### News Analysis
[Analysis of the calling news article coverage]

### Investment Recommendation
[Reasoning for the recommendation]

**Final Recommendation:** [Invest / Don't Invest / Defer]
`;
    }

    const prompt = `
    You are an expert investment consultant.
    
    Target Company: ${companyName} (ID: ${companyId})
    
    ## Sources
    
    ### 1. Financial Data (Internal Database - Last Year)
    ${dbDataInfo}
    
    ### 2. Recent News & Updates
    ${newsString}
    
    ## Logic
    - Good sales + good profit + good news → Invest
    - Good sales + good profit + bad news → Don't invest/defer
    - Conflicting/missing data → Explain uncertainty
    
    ## Instructions
    ${promptInstructions}
    
${formatInstructions}
    
    IMPORTANT: Return ONLY the markdown. Do not include quotes or surrounding text.
    `;

    // 4. Call Gemini
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return "# Error\nMissing GEMINI_API_KEY in server environment variables.";
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: "gemini-2.0-flash",
      generationConfig: {
        // @ts-ignore
        thinkingConfig: {
          thinkingBudget: 0,
        },
      }
    });

    const result = await model.generateContent(prompt);
    const text = result.response.text();

    // Save to Cache if we have a title
    if (articleTitle) {
      const cacheKey = `${articleTitle}::${reportType}`;
      reportCache[cacheKey] = text;
    }

    return text;

  } catch (error) {
    console.error("Report Generation Error:", error);
    return `# Error\nFailed to generate report. \n\nDetails: ${(error as Error).message}`;
  }
};
