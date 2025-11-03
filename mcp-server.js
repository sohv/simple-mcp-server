#!/usr/bin/env node

const { Server } = require("@modelcontextprotocol/sdk/server/index.js");
const { StdioServerTransport } = require("@modelcontextprotocol/sdk/server/stdio.js");
const {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} = require("@modelcontextprotocol/sdk/types.js");
const fs = require("fs");
const path = require("path");

class KeywordSearchServer {
  constructor() {
    this.server = new Server(
      {
        name: "keyword-search-server",
        version: "1.0.0",
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.setupToolHandlers();
    
    // Error handling
    this.server.onerror = (error) => console.error("[MCP Error]", error);
    process.on("SIGINT", async () => {
      await this.server.close();
      process.exit(0);
    });
  }

  setupToolHandlers() {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: "search_file",
            description: "Search for a keyword in a specified file",
            inputSchema: {
              type: "object",
              properties: {
                keyword: {
                  type: "string",
                  description: "The keyword to search for",
                },
                file: {
                  type: "string",
                  description: "The file path to search in",
                },
              },
              required: ["keyword", "file"],
            },
          },
        ],
      };
    });

    // Handle tool calls
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      if (name === "search_file") {
        return await this.handleSearchFile(args);
      }

      throw new Error(`Unknown tool: ${name}`);
    });
  }

  async handleSearchFile(args) {
    try {
      const { keyword, file } = args;

      if (!keyword || !file) {
        throw new Error("Missing required parameters: keyword and file");
      }

      // Resolve the file path relative to the current working directory
      const filePath = path.resolve(file);
      
      // Check if file exists
      if (!fs.existsSync(filePath)) {
        throw new Error(`File not found: ${filePath}`);
      }

      // Read and search the file
      const data = fs.readFileSync(filePath, "utf8");
      const lines = data.split("\n");
      const matches = [];

      lines.forEach((line, index) => {
        if (line.includes(keyword)) {
          matches.push({
            lineNumber: index + 1,
            content: line.trim(),
          });
        }
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              keyword,
              file: filePath,
              totalMatches: matches.length,
              matches: matches,
            }, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }

  async run() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error("Keyword Search MCP server running on stdio");
  }
}

// Run the server
const server = new KeywordSearchServer();
server.run().catch(console.error);