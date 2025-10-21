import dotenv from 'dotenv';
import { DatabaseManager } from './database/db';
import { McpClientManager } from './mcp/client';
import { LLMService } from './llm/service';
import { TelegramBot } from './telegram/bot';
import { PortalServer } from './portal/server';

// Load environment variables
dotenv.config();

async function main() {
  console.log('🚀 Starting MCP Hub...\n');

  // Validate required environment variables
  const requiredEnvVars = ['TELEGRAM_BOT_TOKEN', 'ANTHROPIC_API_KEY'];
  const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);

  if (missingVars.length > 0) {
    console.error('❌ Missing required environment variables:', missingVars.join(', '));
    console.error('Please create a .env file based on .env.example');
    process.exit(1);
  }

  // Initialize database
  const dbPath = process.env.DATABASE_PATH || './mcp-hub.db';
  const db = new DatabaseManager(dbPath);
  console.log('✓ Database initialized');

  // Initialize MCP client manager
  const mcpManager = new McpClientManager();
  console.log('✓ MCP client manager initialized');

  // Connect to all enabled MCP servers
  const enabledConnections = db.getEnabledMcpConnections();
  console.log(`\n📡 Connecting to ${enabledConnections.length} MCP server(s)...`);

  for (const connection of enabledConnections) {
    try {
      await mcpManager.connectToServer(connection);
    } catch (error) {
      console.error(`Failed to connect to ${connection.name}:`, error);
    }
  }

  const connectedCount = mcpManager.getConnectedServerIds().length;
  console.log(`✓ Connected to ${connectedCount}/${enabledConnections.length} server(s)\n`);

  // Initialize LLM service
  const llm = new LLMService(process.env.ANTHROPIC_API_KEY);
  console.log('✓ LLM service initialized');

  // Initialize Telegram bot
  const telegramBot = new TelegramBot(
    process.env.TELEGRAM_BOT_TOKEN!,
    db,
    mcpManager,
    llm
  );
  await telegramBot.start();

  // Start web portal
  const portalPort = parseInt(process.env.PORTAL_PORT || '3000');
  const portal = new PortalServer(db, mcpManager, portalPort);
  portal.start();

  console.log('\n✅ MCP Hub is fully operational!\n');
  console.log('Services:');
  console.log(`  • Web Portal: http://localhost:${portalPort}`);
  console.log('  • Telegram Bot: Active');
  console.log(`  • MCP Servers: ${connectedCount} connected`);
  console.log('\nPress Ctrl+C to stop\n');

  // Graceful shutdown
  process.on('SIGINT', async () => {
    console.log('\n\n🛑 Shutting down MCP Hub...');

    await telegramBot.stop();
    await mcpManager.disconnectAll();
    db.close();

    console.log('✓ Shutdown complete');
    process.exit(0);
  });
}

// Run the application
main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
