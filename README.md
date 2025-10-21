# MCP Telegram Hub

A powerful hub application that connects Telegram messages with MCP (Model Context Protocol) servers using LLM-powered message processing.

## Features

- **Telegram Bot Integration**: Listen to messages from Telegram and process them intelligently
- **LLM-Powered Processing**: Uses Claude (Anthropic) to extract intent and parameters from natural language
- **MCP Server Management**: Connect to multiple MCP servers and call their tools
- **Web Portal**: Beautiful web interface to manage MCP server connections
- **Authentication**: Secure login system for portal access
- **Database Storage**: Persistent storage of configurations and message logs
- **Auto-Connection**: Automatically connects to enabled MCP servers on startup

## Architecture

```
Telegram Message → LLM (Claude) → Extract Intent → Call MCP Tool → Generate Response
                                                         ↓
                                                    Web Portal
                                                   (Manage MCPs)
```

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd mcp-telegram-hub
```

2. Install dependencies:
```bash
npm install
```

3. Create a `.env` file based on `.env.example`:
```bash
cp .env.example .env
```

4. Configure your environment variables in `.env`:
```env
# Telegram Bot Token (get from @BotFather on Telegram)
TELEGRAM_BOT_TOKEN=your_telegram_bot_token_here

# Anthropic API Key (get from https://console.anthropic.com/)
ANTHROPIC_API_KEY=your_anthropic_api_key_here

# Portal Configuration
PORTAL_PORT=3000
SESSION_SECRET=your_random_session_secret_here

# Database
DATABASE_PATH=./mcp-hub.db

# Admin Credentials (change after first login!)
ADMIN_USERNAME=admin
ADMIN_PASSWORD=changeme
```

## Getting Started

### 1. Build the project:
```bash
npm run build
```

### 2. Start the application:
```bash
npm start
```

Or for development with auto-reload:
```bash
npm run dev
```

### 3. Access the Web Portal:
Open your browser and navigate to:
```
http://localhost:3000
```

Login with the credentials from your `.env` file (default: admin/changeme)

### 4. Configure MCP Servers:

In the web portal, click "Add MCP Server" and configure your MCP servers:

**Example: Adding a filesystem MCP server**
- Name: `filesystem`
- Command: `npx`
- Args: `["-y", "@modelcontextprotocol/server-filesystem", "/path/to/directory"]`
- Env: `{}`

**Example: Adding a custom MCP server**
- Name: `my-custom-server`
- Command: `node`
- Args: `["/path/to/your/mcp-server.js"]`
- Env: `{"API_KEY": "your-key"}`

### 5. Start Messaging on Telegram:

Send a message to your Telegram bot. The bot will:
1. Receive your message
2. Use Claude to understand your intent
3. Determine if an MCP tool should be called
4. Execute the tool if needed
5. Generate a natural language response

## Usage Examples

### Telegram Bot Commands:

- `/start` - Show welcome message
- `/servers` - List all configured MCP servers
- `/tools` - List all available tools from connected servers

### Natural Language Examples:

If you have a filesystem MCP server connected:
- "List files in the documents folder"
- "Read the contents of config.json"
- "Create a new file called test.txt"

The LLM will automatically:
1. Understand your intent
2. Find the appropriate MCP server and tool
3. Extract the necessary parameters
4. Execute the tool
5. Format the response naturally

## API Endpoints

The web portal exposes these REST API endpoints:

- `GET /api/connections` - List all MCP connections
- `GET /api/connections/:id` - Get a specific connection
- `POST /api/connections` - Create a new connection
- `PUT /api/connections/:id` - Update a connection
- `DELETE /api/connections/:id` - Delete a connection
- `POST /api/connections/:id/test` - Test a connection
- `GET /api/connections/:id/tools` - List tools for a connection

## Project Structure

```
mcp-telegram-hub/
├── src/
│   ├── database/          # Database management
│   │   ├── db.ts          # Database manager class
│   │   └── schema.sql     # SQL schema
│   ├── llm/               # LLM integration
│   │   └── service.ts     # Claude/LLM service
│   ├── mcp/               # MCP client management
│   │   └── client.ts      # MCP client manager
│   ├── portal/            # Web portal
│   │   ├── routes/        # Express routes
│   │   ├── views/         # EJS templates
│   │   └── server.ts      # Express server
│   ├── telegram/          # Telegram bot
│   │   └── bot.ts         # Bot implementation
│   ├── types/             # TypeScript types
│   │   └── index.ts       # Type definitions
│   └── index.ts           # Main entry point
├── .env.example           # Environment template
├── package.json
├── tsconfig.json
└── README.md
```

## Development

### Watch mode (auto-rebuild on changes):
```bash
npm run watch
```

### Run in development mode:
```bash
npm run dev
```

### Build for production:
```bash
npm run build
npm start
```

## Database Schema

The application uses SQLite with the following tables:

- `mcp_connections` - Stores MCP server configurations
- `users` - Portal user authentication
- `message_log` - Logs all processed messages (optional)

## Security Notes

1. **Change default credentials**: Update `ADMIN_USERNAME` and `ADMIN_PASSWORD` in `.env`
2. **Use HTTPS in production**: Set `secure: true` for session cookies
3. **Protect your API keys**: Never commit `.env` to version control
4. **Session secret**: Use a strong, random `SESSION_SECRET`

## Troubleshooting

### Bot not responding:
- Check that `TELEGRAM_BOT_TOKEN` is correct
- Verify bot is started with `/start` command
- Check console logs for errors

### MCP server not connecting:
- Use "Test" button in web portal
- Verify command and args are correct
- Check that MCP server is installed and accessible

### LLM not extracting intent:
- Verify `ANTHROPIC_API_KEY` is valid
- Check API rate limits
- Review console logs for errors

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

MIT

## Support

For issues and questions, please open an issue on GitHub.

---

Built with:
- [Model Context Protocol SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- [Anthropic Claude](https://www.anthropic.com/)
- [Telegraf](https://telegraf.js.org/)
- [Express](https://expressjs.com/)
