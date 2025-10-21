import { Application, Request, Response, NextFunction } from 'express';
import { DatabaseManager } from '../../database/db';
import { McpClientManager } from '../../mcp/client';

// Extend Express Session to include userId
declare module 'express-session' {
  interface SessionData {
    userId?: number;
    username?: string;
  }
}

// Authentication middleware
function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (req.session.userId) {
    next();
  } else {
    res.redirect('/login');
  }
}

export function setupRoutes(
  app: Application,
  db: DatabaseManager,
  mcpManager: McpClientManager
) {
  // Login page
  app.get('/login', (req, res) => {
    if (req.session.userId) {
      return res.redirect('/');
    }
    res.render('login', { error: null });
  });

  app.post('/login', (req, res) => {
    const { username, password } = req.body;

    const user = db.verifyUser(username, password);

    if (user) {
      req.session.userId = user.id;
      req.session.username = user.username;
      res.redirect('/');
    } else {
      res.render('login', { error: 'Invalid username or password' });
    }
  });

  // Logout
  app.get('/logout', (req, res) => {
    req.session.destroy(() => {
      res.redirect('/login');
    });
  });

  // Dashboard (requires auth)
  app.get('/', requireAuth, (req, res) => {
    const connections = db.getAllMcpConnections();
    const connectedIds = mcpManager.getConnectedServerIds();

    const connectionsWithStatus = connections.map(conn => ({
      ...conn,
      connected: connectedIds.includes(conn.id)
    }));

    res.render('dashboard', {
      username: req.session.username,
      connections: connectionsWithStatus
    });
  });

  // API: Get all MCP connections
  app.get('/api/connections', requireAuth, (req, res) => {
    const connections = db.getAllMcpConnections();
    const connectedIds = mcpManager.getConnectedServerIds();

    const connectionsWithStatus = connections.map(conn => ({
      ...conn,
      connected: connectedIds.includes(conn.id)
    }));

    res.json(connectionsWithStatus);
  });

  // API: Get single MCP connection
  app.get('/api/connections/:id', requireAuth, (req, res) => {
    const id = parseInt(req.params.id);
    const connection = db.getMcpConnection(id);

    if (!connection) {
      return res.status(404).json({ error: 'Connection not found' });
    }

    res.json({
      ...connection,
      connected: mcpManager.isConnected(id)
    });
  });

  // API: Create MCP connection
  app.post('/api/connections', requireAuth, async (req, res) => {
    try {
      const { name, command, args, env } = req.body;

      // Validate input
      if (!name || !command) {
        return res.status(400).json({ error: 'Name and command are required' });
      }

      const connection = db.createMcpConnection(
        name,
        command,
        args || [],
        env || {}
      );

      // Try to connect
      try {
        await mcpManager.connectToServer(connection);
      } catch (error: any) {
        console.error('Failed to connect to new server:', error);
        // Don't delete the connection, just mark it as failed to connect
      }

      res.json({
        ...connection,
        connected: mcpManager.isConnected(connection.id)
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // API: Update MCP connection
  app.put('/api/connections/:id', requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { name, command, args, env, enabled } = req.body;

      const connection = db.updateMcpConnection(id, {
        name,
        command,
        args,
        env,
        enabled
      });

      if (!connection) {
        return res.status(404).json({ error: 'Connection not found' });
      }

      // Reconnect if connection details changed
      if (connection.enabled && (command || args || env)) {
        try {
          await mcpManager.reconnectToServer(connection);
        } catch (error) {
          console.error('Failed to reconnect:', error);
        }
      } else if (!connection.enabled) {
        await mcpManager.disconnectFromServer(id);
      }

      res.json({
        ...connection,
        connected: mcpManager.isConnected(connection.id)
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // API: Delete MCP connection
  app.delete('/api/connections/:id', requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);

      // Disconnect first
      await mcpManager.disconnectFromServer(id);

      const success = db.deleteMcpConnection(id);

      if (!success) {
        return res.status(404).json({ error: 'Connection not found' });
      }

      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // API: Test connection
  app.post('/api/connections/:id/test', requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const connection = db.getMcpConnection(id);

      if (!connection) {
        return res.status(404).json({ error: 'Connection not found' });
      }

      // Try to connect/reconnect
      await mcpManager.reconnectToServer(connection);

      // Get tools to verify connection
      const tools = await mcpManager.listTools(id);

      res.json({
        success: true,
        connected: true,
        toolCount: tools.length,
        tools: tools.map(t => ({ name: t.name, description: t.description }))
      });
    } catch (error: any) {
      res.json({
        success: false,
        connected: false,
        error: error.message
      });
    }
  });

  // API: Get tools for a connection
  app.get('/api/connections/:id/tools', requireAuth, async (req, res) => {
    try {
      const id = parseInt(req.params.id);

      if (!mcpManager.isConnected(id)) {
        return res.status(400).json({ error: 'Server not connected' });
      }

      const tools = await mcpManager.listTools(id);
      res.json(tools);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });
}
