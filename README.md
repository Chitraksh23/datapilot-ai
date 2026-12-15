# DataPilot AI

[Open the demo](https://chitraksh23.github.io/datapilot-ai/) · Browser-based analytics with LangGraph, MCP, PostgreSQL, SQLite and optional on-device Qwen inference.

## Try it in two minutes

1. Start with 2,400 synthetic sales rows. Choose **Top 3 products by revenue**. Monitor should lead with 9,757,824.
2. Open **Workflow** to inspect the tool calls and **SQL** to see the generated statement. Both databases run on the device.
3. Enable **Local AI**, enter **Which territories made the most money?** and press **Run analysis**. The first run fetches roughly 800 MB of Qwen2.5-0.5B-Instruct q4 weights and supporting files from Hugging Face. Allow time for CPU inference. The expected interpretation is total revenue by region. South leads with 7,983,581.
4. Import your own CSV or XLSX and ask for an average, category ranking or monthly total. Use **Save CSV** for rows or **Export report** for a portable HTML file containing the chart, data, question and SQL. Open the report in a browser to print or save as PDF.

## Run locally

On Windows extract the archive and double-click **Start DataPilot.cmd**. Python 3.10+ must be on PATH. Keep its terminal open. Elsewhere use `python3 launch.py`. The bundled dashboard works offline in direct mode without npm. Serve dist/ over HTTPS for a separate static deployment with .mjs as JavaScript and .wasm as application/wasm.

## How the workflow works

- A LangGraph supervisor coordinates six stages. The browser creates a real MCP client and server linked by an in-memory transport. The schema tool lists columns and types.
- With Local AI enabled, a planner proposes a constrained query, a reviewer checks its meaning, and an analyst selects from verified numerical observations. The roles share one Qwen model via Transformers.js in a worker. A valid explicit query takes precedence if a draft would change its plan. Unsupported drafts can be rejected. Direct mode and sample buttons use deterministic planning and reporting.
- The compiler restricts operations to known columns, validated aggregates and bound values. The SQL tool runs a read-only SQLite query. An optional second MCP tool executes it independently on embedded PostgreSQL (PGlite) in a read-only transaction. Cross-checking detects differences in result shape, labels or numbers. Agreement does not prove the user intent was interpreted correctly.
- All calculations happen in the browser. Imported records are held in session memory. Reload to clear. Model files can remain in browser cache. No paid API, cloud database, tracking script or runtime API key is configured.

## Input and scope

Use a single UTF-8 CSV or the first worksheet of an XLSX with one header row, unique names of at most 63 UTF-8 bytes, decimal numbers and YYYY-MM-DD dates. Limit 5 MB, 50,000 rows, 60 columns and 600,000 cells. Avoid merged cells and formulas without cached values. Review unfamiliar workbooks before import. One numeric measure per question. Supported operations include sum, mean, minimum, maximum, row count, one grouping, rankings, category filters and year filters. Date trends use the first date column. Category filters need exact values in columns with at most 100 distinct entries. Results are capped at 100 groups. Do not assume support for arbitrary joins, forecasts or causal explanations. Always review the generated SQL. Browser memory, network policies and model availability can limit local inference. Uncheck Local AI or PostgreSQL verification to run a lighter query.

## Developer setup

Use Node 22+ and `npm ci --ignore-scripts` for development. Run `npm run build` to rebuild the LangGraph and MCP browser bundle and refresh PostgreSQL assets. The remaining UI modules in dist/ are source files. Other vendored assets include sql.js 1.13.0, Papa Parse 5.5.3 and Transformers.js 3.7.6. Model weights are fetched separately.

- `npm test` checks the query engine, validation, a stdio client/server round trip, cross-engine execution, a simulated incorrect draft, and dataset replacement.
- `node benchmark.mjs` checks 100 direct-mode questions against independent JavaScript calculations on synthetic sales data. All 100 passed locally. This measures a fixed grammar on one dataset, not general LLM accuracy.
- For a desktop MCP client use command **node** and arguments containing the absolute path to mcp.mjs and optionally an absolute CSV path. The separate local server exposes **describe_data** and **analyze** using SQLite. Without a CSV it uses the sample. Connect only trusted clients since results are returned to them. The public browser uses its own MCP session and has no access to local server files.

## Publishing

GitHub Pages serves the bundled files in `dist/`. Push changes to that folder on `main` to redeploy automatically. To deploy again manually, open **Actions**, select **Publish GitHub Pages** and choose **Run workflow**.
