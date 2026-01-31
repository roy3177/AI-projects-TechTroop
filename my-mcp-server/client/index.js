// client/index.js
import dotenv from "dotenv";
dotenv.config();
import { GoogleGenAI } from "@google/genai";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import path from "path";
import { fileURLToPath } from "url";

// Get current directory path:
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Import and setup Gemini:
const genAI = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});
console.log("Gemini connection ready!");

//We create async function to connect to MCP server:
async function connectToMCPServer() {
    // Get ABSOLUTE path to MCP server:
    const mcpServerPath = path.resolve(__dirname, "../mcp-server/index.js");
    console.log("MCP Server path:", mcpServerPath);

    // Create communication channel:    
    const transport = new StdioClientTransport({
        command: "node",
        args: [mcpServerPath]
    });
    // Create MCP client:    
    const mcpClient = new Client({
        name: "gemini-mcp-client",
        version: "1.0.0"
    });
    // Connect client to server through transport:    
    await mcpClient.connect(transport);
    console.log("Connected to MCP Server!");

    return mcpClient;
}


// Get tools from MCP and convert for Gemini:
async function getToolsForGemini(mcpClient) {

    // Get all tools from MCP server:
    const { tools } = await mcpClient.listTools();
    console.log("Found tools:", tools.map(t => t.name));

    // Convert MCP tools to Gemini format:
    const geminiTools = tools.map(tool => ({
        name: tool.name,
        description: tool.description,
        parameters: tool.inputSchema
    }));

    return geminiTools;
}

// Main chat function:
async function chat(userMessage, mcpClient, geminiTools) {

    console.log("\nUser:", userMessage);

    // Create Gemini model with tools:
    const model = genAI.models;

    // Send message to Gemini:
    const response = await model.generateContent({
        model: "gemini-2.0-flash",
        contents: userMessage,
        config: {
            tools: [{ functionDeclarations: geminiTools }]
        }
    });

    // Check if Gemini wants to use a tool:
    const candidate = response.candidates[0];
    const part = candidate.content.parts[0];

    // If Gemini wants to call a function:
    if (part.functionCall) {
        const functionName = part.functionCall.name;
        const functionArgs = part.functionCall.args;

        console.log(` Gemini wants to call: ${functionName}`);
        console.log(` With arguments:`, functionArgs);

        // Call the MCP tool:
        const toolResult = await mcpClient.callTool({
            name: functionName,
            arguments: functionArgs
        });

        console.log(" Tool result:", toolResult.content[0].text);

        // Send result back to Gemini for final response:
        const finalResponse = await model.generateContent({
            model: "gemini-2.0-flash",
            contents: [
                { role: "user", parts: [{ text: userMessage }] },
                { role: "model", parts: [part] },
                {
                    role: "user", parts: [{
                        functionResponse: {
                            name: functionName,
                            response: { result: toolResult.content[0].text }
                        }
                    }]
                }
            ],
            config: {
                tools: [{ functionDeclarations: geminiTools }]
            }
        });

        const finalText = finalResponse.candidates[0].content.parts[0].text;
        console.log("Gemini:", finalText);
        return finalText;
    }

    // If no function call, just return text:
    const textResponse = part.text;
    console.log("Gemini:", textResponse);
    return textResponse;
}

// Main function - runs everything:
async function main() {
    try {
        console.log(" Starting Meeting Scheduler...\n");

        // Step 1: Connect to MCP Server
        const mcpClient = await connectToMCPServer();

        // Step 2: Get tools for Gemini
        const geminiTools = await getToolsForGemini(mcpClient);

        // Step 3: Test some commands!
        console.log("\n--- Testing the system ---\n");

        // Test 1: Schedule a meeting
        await chat("Schedule a meeting with Dan on 2026-01-30 at 3pm about project review", mcpClient, geminiTools);

        // Wait 5 seconds between requests:
        await new Promise(resolve => setTimeout(resolve, 5000));

        // Test 2: List all meetings
        await chat("Show me all my meetings", mcpClient, geminiTools);

        // Wait 5 seconds:
        await new Promise(resolve => setTimeout(resolve, 5000));

        // Test 3: Ask a normal question
        await chat("What can you help me with?", mcpClient, geminiTools);


        console.log("\n All tests completed!");

    } catch (error) {
        console.error("Error:", error.message);
    }
}

// Run the program:
main();
