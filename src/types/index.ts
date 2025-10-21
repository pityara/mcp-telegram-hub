// MCP Connection Configuration
export interface McpConnection {
  id: number;
  name: string;
  command: string;
  args: string[]; // JSON array stored as string in DB
  env?: Record<string, string>; // JSON object stored as string in DB
  enabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// Telegram Message Context
export interface TelegramContext {
  chatId: number;
  messageId: number;
  userId: number;
  text: string;
  timestamp: Date;
}

// LLM Extraction Result
export interface ExtractionResult {
  intent: string;
  mcpServer?: string;
  toolName?: string;
  parameters?: Record<string, any>;
  confidence: number;
}

// MCP Tool Call Request
export interface McpToolCall {
  serverId: number;
  toolName: string;
  parameters: Record<string, any>;
}

// MCP Tool Result
export interface McpToolResult {
  success: boolean;
  result?: any;
  error?: string;
}

// User Session
export interface UserSession {
  id: number;
  username: string;
  passwordHash: string;
  createdAt: Date;
}
