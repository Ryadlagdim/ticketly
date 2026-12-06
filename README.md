# Ticketly

**Helpdesk board with SLA tracking.** A Kanban helpdesk: drag tickets between columns, track SLA timers per priority, comment, filter, and see insights. Runs fully in the browser.

**Live demo:** https://ryadlagdim.github.io/ticketly/

![board](screenshots/board.png)
![insights](screenshots/insights.png)
![mobile](screenshots/mobile.png)

## Features
- Kanban board with drag and drop (and a Move menu for touch and keyboard)
- Ticket CRUD with validation, tags, assignee, comments and activity history
- SLA window by priority (urgent 4h, high 8h, normal 24h, low 72h), states: ok, soon, breached, met, missed; changing priority recomputes the due time
- Insights: SLA compliance, average resolution time, workload per agent, charts in plain CSS
- Agents CRUD (an agent with open tickets cannot be removed)
- CSV export (formula-injection safe), JSON backup and validated restore, print view

## Tests
13 unit tests on the core logic (`npm test`) and a browser flow test (`npm run e2e`) covering validation, XSS text rendering, create, move, drag and drop, comments, persistence, search, delete.

```bash
npm install      # only needed for the browser test (puppeteer-core)
npm test         # unit tests, Node 20+
python3 -m http.server 8080 &   # then:
npm run e2e -- http://localhost:8080/
```

## Run locally
No build step. Serve the folder with any static server and open `index.html`.

## Security notes (honest)
- Data lives in your browser (`localStorage`). There is no login, no server and no sync, so it is a single-device demo. A real product needs a backend with authentication, authorization and a database.
- All user text is rendered with `textContent` (never `innerHTML`); a test checks that HTML in a field shows as text.
- A Content-Security-Policy meta tag blocks inline scripts and remote resources. A meta tag is weaker than real response headers.
- CSV export neutralises spreadsheet formulas. Imported backups are validated before they replace data.

## Structure
js/core.js logic, js/app.js UI, js/common.js helpers; `tests/` unit and browser tests.

## License
MIT
