import { Telegraf } from 'telegraf';
import { DatabaseManager } from '../database/db';
import { McpClientManager } from '../mcp/client';
import { LLMService } from '../llm/service';
import { TelegramContext } from '../types';

export class TelegramBot {
  private bot: Telegraf;
  private db: DatabaseManager;
  private mcpManager: McpClientManager;
  private llm: LLMService;

  constructor(
    token: string,
    db: DatabaseManager,
    mcpManager: McpClientManager,
    llm: LLMService
  ) {
    this.bot = new Telegraf(token);
    this.db = db;
    this.mcpManager = mcpManager;
    this.llm = llm;

    this.setupHandlers();
  }

  private setupHandlers() {
    // Start command
    this.bot.command('start', async (ctx) => {
      await ctx.reply(
        'Welcome to MCP Hub! 🤖\n\n' +
        'I can help you interact with various MCP servers. Just send me a message and I\'ll figure out what you need!\n\n' +
        'Commands:\n' +
        '/start - Show this message\n' +
        '/servers - List available MCP servers\n' +
        '/tools - List all available tools'
      );
    });

    // List servers command
    this.bot.command('servers', async (ctx) => {
      const connections = this.db.getEnabledMcpConnections();

      if (connections.length === 0) {
        await ctx.reply('No MCP servers configured. Please configure them via the web portal.');
        return;
      }

      const serverList = connections.map((conn, idx) => {
        const status = this.mcpManager.isConnected(conn.id) ? '✓' : '✗';
        return `${idx + 1}. ${status} ${conn.name}`;
      }).join('\n');

      await ctx.reply(`Available MCP Servers:\n\n${serverList}\n\n✓ = Connected, ✗ = Disconnected`);
    });

    // List tools command
    this.bot.command('tools', async (ctx) => {
      const connections = this.db.getEnabledMcpConnections();

      if (connections.length === 0) {
        await ctx.reply('No MCP servers configured.');
        return;
      }

      let toolsList = '';

      for (const conn of connections) {
        if (!this.mcpManager.isConnected(conn.id)) {
          continue;
        }

        try {
          const tools = await this.mcpManager.listTools(conn.id);
          if (tools.length > 0) {
            toolsList += `\n${conn.name}:\n`;
            tools.forEach(tool => {
              toolsList += `  • ${tool.name}${tool.description ? ': ' + tool.description : ''}\n`;
            });
          }
        } catch (error) {
          console.error(`Error listing tools for ${conn.name}:`, error);
        }
      }

      if (toolsList) {
        await ctx.reply(`Available Tools:${toolsList}`);
      } else {
        await ctx.reply('No tools available from connected servers.');
      }
    });

    // Handle all text messages
    this.bot.on('text', async (ctx) => {
      try {
        await this.handleMessage(ctx);
      } catch (error) {
        console.error('Error handling message:', error);
        await ctx.reply('Sorry, I encountered an error processing your message. Please try again.');
      }
    });

    // Error handling
    this.bot.catch((err, ctx) => {
      console.error('Telegram bot error:', err);
    });
  }

  private async handleMessage(ctx: any) {
    const messageText = ctx.message.text;
    const chatId = ctx.chat.id;
    const userId = ctx.from.id;

    // Skip if it's a command
    if (messageText.startsWith('/')) {
      return;
    }

    // Send typing indicator
    await ctx.sendChatAction('typing');

    // Get enabled MCP connections
    const connections = this.db.getEnabledMcpConnections();

    if (connections.length === 0) {
      await ctx.reply('No MCP servers are configured. Please set them up via the web portal.');
      return;
    }

    // Prepare server information with tools for LLM
    const serverInfo = await Promise.all(
      connections
        .filter(conn => this.mcpManager.isConnected(conn.id))
        .map(async conn => {
          try {
            const tools = await this.mcpManager.listTools(conn.id);
            return {
              id: conn.id,
              name: conn.name,
              tools
            };
          } catch (error) {
            console.error(`Error getting tools for ${conn.name}:`, error);
            return {
              id: conn.id,
              name: conn.name,
              tools: []
            };
          }
        })
    );

    // Use LLM to extract intent
    const extraction = await this.llm.extractIntent(messageText, serverInfo);

    console.log('Extraction result:', extraction);

    // Log the message
    this.db.logMessage(
      chatId,
      userId,
      messageText,
      extraction.intent,
      extraction.mcpServer || undefined,
      extraction.toolName || undefined
    );

    // If LLM determined we need to call a tool
    if (extraction.mcpServer && extraction.toolName && extraction.confidence > 0.6) {
      const server = connections.find(c => c.name.toLowerCase() === extraction.mcpServer?.toLowerCase());

      if (server && this.mcpManager.isConnected(server.id)) {
        await ctx.reply(`🔧 Calling ${extraction.toolName} on ${server.name}...`);

        const result = await this.mcpManager.callTool(
          server.id,
          extraction.toolName,
          extraction.parameters || {}
        );

        // Log the result
        this.db.logMessage(
          chatId,
          userId,
          messageText,
          extraction.intent,
          server.name,
          extraction.toolName,
          result
        );

        // Generate a natural language response
        const response = await this.llm.generateResponse(
          messageText,
          result,
          `Tool: ${extraction.toolName}, Server: ${server.name}`
        );

        await ctx.reply(response);
      } else {
        await ctx.reply(`The server "${extraction.mcpServer}" is not available or not connected.`);
      }
    } else {
      // Just conversation, generate a response
      const response = await this.llm.generateResponse(messageText);
      await ctx.reply(response);
    }
  }

  async start() {
    console.log('Starting Telegram bot...');
    await this.bot.launch();
    console.log('✓ Telegram bot is running');

    // Enable graceful stop
    process.once('SIGINT', () => this.stop());
    process.once('SIGTERM', () => this.stop());
  }

  async stop() {
    console.log('Stopping Telegram bot...');
    this.bot.stop();
  }
}
