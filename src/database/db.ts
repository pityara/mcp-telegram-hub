import Database from 'better-sqlite3';
import * as fs from 'fs';
import * as path from 'path';
import * as bcrypt from 'bcrypt';
import { McpConnection, UserSession } from '../types';

export class DatabaseManager {
  private db: Database.Database;

  constructor(dbPath: string = './mcp-hub.db') {
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.initialize();
  }

  private initialize() {
    // Read and execute schema
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf-8');
    this.db.exec(schema);

    // Create default admin user if not exists
    this.createDefaultAdmin();
  }

  private createDefaultAdmin() {
    const username = process.env.ADMIN_USERNAME || 'admin';
    const password = process.env.ADMIN_PASSWORD || 'changeme';

    const existingUser = this.db.prepare('SELECT id FROM users WHERE username = ?').get(username);

    if (!existingUser) {
      const passwordHash = bcrypt.hashSync(password, 10);
      this.db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run(username, passwordHash);
      console.log(`Created default admin user: ${username}`);
    }
  }

  // MCP Connections CRUD
  getAllMcpConnections(): McpConnection[] {
    const rows = this.db.prepare('SELECT * FROM mcp_connections ORDER BY name').all();
    return rows.map(this.rowToMcpConnection);
  }

  getEnabledMcpConnections(): McpConnection[] {
    const rows = this.db.prepare('SELECT * FROM mcp_connections WHERE enabled = 1 ORDER BY name').all();
    return rows.map(this.rowToMcpConnection);
  }

  getMcpConnection(id: number): McpConnection | undefined {
    const row = this.db.prepare('SELECT * FROM mcp_connections WHERE id = ?').get(id);
    return row ? this.rowToMcpConnection(row) : undefined;
  }

  getMcpConnectionByName(name: string): McpConnection | undefined {
    const row = this.db.prepare('SELECT * FROM mcp_connections WHERE name = ?').get(name);
    return row ? this.rowToMcpConnection(row) : undefined;
  }

  createMcpConnection(
    name: string,
    command: string,
    args: string[],
    env?: Record<string, string>
  ): McpConnection {
    const result = this.db.prepare(
      'INSERT INTO mcp_connections (name, command, args, env) VALUES (?, ?, ?, ?)'
    ).run(name, command, JSON.stringify(args), JSON.stringify(env || {}));

    return this.getMcpConnection(result.lastInsertRowid as number)!;
  }

  updateMcpConnection(
    id: number,
    updates: Partial<Omit<McpConnection, 'id' | 'createdAt'>>
  ): McpConnection | undefined {
    const fields: string[] = [];
    const values: any[] = [];

    if (updates.name !== undefined) {
      fields.push('name = ?');
      values.push(updates.name);
    }
    if (updates.command !== undefined) {
      fields.push('command = ?');
      values.push(updates.command);
    }
    if (updates.args !== undefined) {
      fields.push('args = ?');
      values.push(JSON.stringify(updates.args));
    }
    if (updates.env !== undefined) {
      fields.push('env = ?');
      values.push(JSON.stringify(updates.env));
    }
    if (updates.enabled !== undefined) {
      fields.push('enabled = ?');
      values.push(updates.enabled ? 1 : 0);
    }

    fields.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id);

    if (fields.length > 1) { // > 1 because updated_at is always added
      this.db.prepare(
        `UPDATE mcp_connections SET ${fields.join(', ')} WHERE id = ?`
      ).run(...values);
    }

    return this.getMcpConnection(id);
  }

  deleteMcpConnection(id: number): boolean {
    const result = this.db.prepare('DELETE FROM mcp_connections WHERE id = ?').run(id);
    return result.changes > 0;
  }

  // User Management
  getUserByUsername(username: string): UserSession | undefined {
    const row = this.db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;
    if (!row) return undefined;

    return {
      id: row.id,
      username: row.username,
      passwordHash: row.password_hash,
      createdAt: new Date(row.created_at)
    };
  }

  verifyUser(username: string, password: string): UserSession | null {
    const user = this.getUserByUsername(username);
    if (!user) return null;

    const valid = bcrypt.compareSync(password, user.passwordHash);
    return valid ? user : null;
  }

  // Message Logging
  logMessage(
    chatId: number,
    userId: number,
    messageText: string,
    intent?: string,
    mcpServer?: string,
    toolName?: string,
    result?: any
  ) {
    this.db.prepare(
      `INSERT INTO message_log (chat_id, user_id, message_text, intent, mcp_server, tool_name, result)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      chatId,
      userId,
      messageText,
      intent || null,
      mcpServer || null,
      toolName || null,
      result ? JSON.stringify(result) : null
    );
  }

  // Helper method to convert DB row to McpConnection
  private rowToMcpConnection(row: any): McpConnection {
    return {
      id: row.id,
      name: row.name,
      command: row.command,
      args: JSON.parse(row.args),
      env: JSON.parse(row.env),
      enabled: row.enabled === 1,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at)
    };
  }

  close() {
    this.db.close();
  }
}
