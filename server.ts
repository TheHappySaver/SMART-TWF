import express from "express";
import path from "path";
import { fileURLToPath } from "url";

// Compatibility logic for __dirname in ESM/CJS
const getBaseDir = () => {
  try {
    const __filename = fileURLToPath(import.meta.url);
    return path.dirname(__filename);
  } catch (e) {
    // Falls back to current directory in CJS or if ESM logic fails
    return process.cwd();
  }
};

const baseDir = getBaseDir();

async function createServer() {
  const app = express();
  const PORT = process.env.PORT || 3000;

  app.use(express.json());

  // Health check for platform deployment
  app.get("/health", (req, res) => res.status(200).send("OK"));

  // API Route: Fetch Stock Data from Yahoo Finance
  app.get("/api/stock/:symbol", async (req, res) => {
    const { symbol } = req.params;
    const { range = "1mo", interval = "1d" } = req.query;
    
    try {
      // Yahoo Finance API
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?range=${range}&interval=${interval}`;
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Yahoo Finance responded with status: ${response.status}`);
      }
      const data = await response.json();
      
      if (data.chart?.error) {
        return res.status(404).json({ error: data.chart.error });
      }
      
      res.json(data);
    } catch (error) {
      console.error("Error fetching stock data:", error);
      res.status(500).json({ error: "Failed to fetch stock data" });
    }
  });

  // Serve static files in production
  const isProd = process.env.NODE_ENV === "production" || process.env.NODE_ENV === "preview";
  
  if (!isProd) {
    try {
      const { createServer: createViteServer } = await import("vite");
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: "spa",
      });
      app.use(vite.middlewares);
    } catch (err) {
      console.warn("Vite not found, falling back to static serving");
      serveProdStatic(app);
    }
  } else {
    serveProdStatic(app);
  }

  function serveProdStatic(appInstance: express.Express) {
    // In many environments, process.cwd() is the root of the app.
    // In AI Studio, the build output is in the 'dist' folder.
    const possiblePaths = [
      path.join(process.cwd(), "dist"),
      path.join(baseDir, "."), 
      baseDir
    ];

    let staticPath = "";
    for (const p of possiblePaths) {
      if (p.endsWith("dist") || p.endsWith("dist/")) {
        staticPath = p;
        break;
      }
    }
    
    if (!staticPath) {
      staticPath = path.join(process.cwd(), "dist");
    }

    console.log(`Resolved staticPath: ${staticPath}`);
    appInstance.use(express.static(staticPath));
    
    appInstance.get("*", (req, res) => {
      // Don't serve index.html for API routes
      if (req.path.startsWith("/api/")) {
        return res.status(404).json({ error: "API route not found" });
      }

      const indexPath = path.join(staticPath, "index.html");
      res.sendFile(indexPath, (err) => {
        if (err) {
          console.error(`Failed to send index.html from ${indexPath}:`, err);
          res.status(404).send(`Application shell not found. Ensure the app is correctly built in the 'dist' folder.`);
        }
      });
    });
  }

  return { app, PORT, isProd };
}

// Global variable to hold the initialized app for serverless environments
let serverInstance: { app: express.Express; PORT: string | number; isProd: boolean } | null = null;

async function getApp() {
  if (!serverInstance) {
    serverInstance = await createServer();
  }
  return serverInstance.app;
}

// Standalone start logic
if (process.env.NODE_ENV !== "test" && !process.env.VERCEL) {
  createServer().then(({ app, PORT, isProd }) => {
    app.listen(Number(PORT), "0.0.0.0", () => {
      console.log(`Server running on http://0.0.0.0:${PORT} in mode: ${isProd ? "production" : "development"}`);
      console.log(`Working directory: ${process.cwd()}`);
      console.log(`Base directory: ${baseDir}`);
    });
  });
}

export default getApp;
