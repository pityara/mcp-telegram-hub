import express from 'express';
import session from 'express-session';
import path from 'path';
import { DatabaseManager } from '../database/db';
import { McpClientManager } from '../mcp/client';
import { setupRoutes } from './routes';

export class PortalServer {
  private app: express.Application;
  private db: DatabaseManager;
  private mcpManager: McpClientManager;
  private port: number;

  constructor(db: DatabaseManager, mcpManager: McpClientManager, port: number = 3000) {
    this.app = express();
    this.db = db;
    this.mcpManager = mcpManager;
    this.port = port;

    this.setupMiddleware();
    this.setupViewEngine();
    this.setupRoutes();
  }

  private setupMiddleware() {
    // Body parsing
    this.app.use(express.json());
    this.app.use(express.urlencoded({ extended: true }));

    // Session management
    this.app.use(
      session({
        secret: process.env.SESSION_SECRET || 'mcp-hub-secret-change-me',
        resave: false,
        saveUninitialized: false,
        cookie: {
          secure: false, // Set to true if using HTTPS
          maxAge: 24 * 60 * 60 * 1000 // 24 hours
        }
      })
    );

    // Static files
    this.app.use(express.static(path.join(__dirname, 'public')));
  }

  private setupViewEngine() {
    this.app.set('view engine', 'ejs');
    this.app.set('views', path.join(__dirname, 'views'));
  }

  private setupRoutes() {
    setupRoutes(this.app, this.db, this.mcpManager);
  }

  start() {
    this.app.listen(this.port, () => {
      console.log(`✓ Web portal running at http://localhost:${this.port}`);
    });
  }
}
