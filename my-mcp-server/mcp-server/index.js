import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({
    name: "meeting-scheduler",
    version: "1.0.0"
});

let meetings = [];

// Create Meeting :
server.tool(
    "create_meeting",
    "Creates a new meeting",
    {
        title: z.string(),
        date: z.string(),
        time: z.string(),
        attendees: z.array(z.string()).optional()
    },
    async ({ title, date, time, attendees = [] }) => {
        const meeting = { id: meetings.length + 1, title, date, time, attendees };
        meetings.push(meeting);
        return { 
            content: [{ type: "text", text: `✅ Meeting Created: ${title} on ${date} at ${time}` }] 
        };
    }
);

// List Meetings:
server.tool("list_meetings", "Lists all meetings", async () => {
    if (meetings.length === 0) {
        return { content: [{ type: "text", text: "📅 No meetings." }] };
    }
    const list = meetings.map(m => `• [${m.id}] ${m.title} - ${m.date} ${m.time}`).join("\n");
    return { content: [{ type: "text", text: `📅 Meetings:\n${list}` }] };
});

// Delete Meeting
server.tool(
    "delete_meeting",
    "Deletes a meeting",
    { id: z.number() },
    async ({ id }) => {
        const index = meetings.findIndex(m => m.id === id);
        if (index === -1) return { content: [{ type: "text", text: `❌ Not found` }] };
        const deleted = meetings.splice(index, 1)[0];
        return { content: [{ type: "text", text: `🗑️ Deleted: ${deleted.title}` }] };
    }
);

const transport = new StdioServerTransport();
await server.connect(transport);
