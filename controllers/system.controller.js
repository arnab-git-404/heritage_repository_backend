export function health(req, res) {
  res.json({ status: "OK", timestamp: new Date().toLocaleString() });
}

export function home(req, res) {
  res.send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>Heritage Repository API</title>
      <style>
        :root { color-scheme: light dark; }
        * { box-sizing: border-box; }
        body {
          margin: 0;
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          padding: 24px;
        }
        .card {
          max-width: 520px;
          width: 100%;
          border: 1px solid rgba(128, 128, 128, 0.25);
          border-radius: 16px;
          padding: 40px;
          text-align: center;
        }
        .status-dot {
          display: inline-block;
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: #22c55e;
          box-shadow: 0 0 8px #22c55e;
          margin-right: 8px;
        }
        h1 {
          font-size: 1.5rem;
          margin: 16px 0 8px;
        }
        p.subtitle {
          color: #94a3b8;
          margin: 0 0 28px;
          font-size: 0.95rem;
        }
        .status-pill {
          display: inline-flex;
          align-items: center;
          background: rgba(34, 197, 94, 0.12);
          border: 1px solid rgba(34, 197, 94, 0.3);
          color: #4ade80;
          padding: 6px 14px;
          border-radius: 999px;
          font-size: 0.85rem;
          font-weight: 600;
          letter-spacing: 0.02em;
        }
        .links {
          margin-top: 28px;
          display: flex;
          gap: 12px;
          justify-content: center;
          flex-wrap: wrap;
        }
        .links a {
          color: #93c5fd;
          text-decoration: none;
          font-size: 0.9rem;
          border: 1px solid rgba(147, 197, 253, 0.3);
          padding: 8px 16px;
          border-radius: 8px;
          transition: background 0.15s ease;
        }
        .links a:hover {
          background: rgba(147, 197, 253, 0.1);
        }
        footer {
          margin-top: 24px;
          font-size: 0.75rem;
          color: #64748b;
        }
      </style>
    </head>
    <body>
      <div class="card">
        <span class="status-pill"><span class="status-dot"></span>Online</span>
        <h1>Heritage Repository</h1>
        <p class="subtitle">Backend server is up and running.</p>
        <div class="links">
          <a href="/api/health">Health Check</a>
        </div>
        <footer>${new Date().toLocaleString()}</footer>
      </div>
    </body>
    </html>
  `);
}
