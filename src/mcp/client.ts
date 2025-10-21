import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { McpConnection, McpToolResult } from '../types';

export class McpClientManager {
  private clients: Map<number, Client> = new Map();
  private transports: Map<number, StdioClientTransport> = new Map();

  async connectToServer(connection: McpConnection): Promise<void> {
    try {
      // Don't reconnect if already connected
      if (this.clients.has(connection.id)) {
        return;
      }

      console.log(`Connecting to MCP server: ${connection.name}`);

      const transport = new StdioClientTransport({
        command: connection.command,
        args: connection.args,
        env: connection.env
      });

      const client = new Client({
        name: 'mcp-telegram-hub',
        version: '1.0.0'
      }, {
        capabilities: {}
      });

      await client.connect(transport);

      this.clients.set(connection.id, client);
      this.transports.set(connection.id, transport);

      console.log(`✓ Connected to ${connection.name}`);
    } catch (error) {
      console.error(`Failed to connect to ${connection.name}:`, error);
      throw error;
    }
  }

  async disconnectFromServer(connectionId: number): Promise<void> {
    const client = this.clients.get(connectionId);
    const transport = this.transports.get(connectionId);

    if (client) {
      try {
        await client.close();
      } catch (error) {
        console.error(`Error closing client ${connectionId}:`, error);
      }
      this.clients.delete(connectionId);
    }

    if (transport) {
      try {
        await transport.close();
      } catch (error) {
        console.error(`Error closing transport ${connectionId}:`, error);
      }
      this.transports.delete(connectionId);
    }
  }

  async reconnectToServer(connection: McpConnection): Promise<void> {
    await this.disconnectFromServer(connection.id);
    await this.connectToServer(connection);
  }

  async listTools(connectionId: number): Promise<any[]> {
    const client = this.clients.get(connectionId);
    if (!client) {
      throw new Error(`No client connected for connection ID ${connectionId}`);
    }

    try {
      const response = await client.listTools();
      return response.tools || [];
    } catch (error) {
      console.error(`Failed to list tools for connection ${connectionId}:`, error);
      throw error;
    }
  }

  async callTool(
    connectionId: number,
    toolName: string,
    parameters: Record<string, any>
  ): Promise<McpToolResult> {
    const client = this.clients.get(connectionId);
    if (!client) {
      return {
        success: false,
        error: `No client connected for connection ID ${connectionId}`
      };
    }

    try {
      console.log(`Calling tool ${toolName} on connection ${connectionId} with params:`, parameters);

      const response = await client.callTool({
        name: toolName,
        arguments: parameters
      });

      return {
        success: true,
        result: response
      };
    } catch (error: any) {
      console.error(`Failed to call tool ${toolName}:`, error);
      return {
        success: false,
        error: error.message || 'Unknown error'
      };
    }
  }

  async findToolInServers(toolName: string): Promise<{ connectionId: number; toolInfo: any } | null> {
    for (const [connectionId, client] of this.clients.entries()) {
      try {
        const tools = await this.listTools(connectionId);
        const tool = tools.find(t => t.name === toolName || t.name.toLowerCase() === toolName.toLowerCase());
        if (tool) {
          return { connectionId, toolInfo: tool };
        }
      } catch (error) {
        console.error(`Error searching tools in connection ${connectionId}:`, error);
      }
    }
    return null;
  }

  getConnectedServerIds(): number[] {
    return Array.from(this.clients.keys());
  }

  isConnected(connectionId: number): boolean {
    return this.clients.has(connectionId);
  }

  async disconnectAll(): Promise<void> {
    const ids = Array.from(this.clients.keys());
    for (const id of ids) {
      await this.disconnectFromServer(id);
    }
  }
}
