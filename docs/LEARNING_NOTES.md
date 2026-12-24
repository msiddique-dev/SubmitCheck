# Learning notes

- **React** renders the page. State controls whether it shows checking, connected or unavailable.
- **HTTP and JSON** let the browser and API exchange data. `GET /api/health` asks for the current API status. HTTP `200` and the `ok` status make up the response contract for this project.
- **Vite** serves the frontend locally. Its proxy forwards paths starting with `/api` to ASP.NET Core and passes the response back to the browser.
- **ASP.NET Core minimal APIs** let you map an HTTP route directly to a handler. The health route gives you a small working example before you add file uploads.
- **Test types** answer different questions. Vitest checks how the client handles sample responses. xUnit sends a request to a hosted instance of the API. Opening the running page verifies the browser and proxy as well.
- **Deterministic validation** means the same archive and confirmed rules produce the same results. Treat extracted rules as candidates until the student confirms them.
