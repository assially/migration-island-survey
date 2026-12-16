# Migration Island Survey

A case-centered research workspace for turning field documents into reviewable sources, comparable cases, and exportable research material.

Built as a graduation project on Han Chinese migration communities in southern China from the Ming and Qing periods onward. The product work covered researcher discovery, requirements documentation, and Axure prototyping. The application and its data model reflect the original research domain.

## Product demo

![Animated walkthrough of pasting field notes, reviewing extracted links, correcting a title, and confirming import](assets/resource-import-demo.gif)

The walkthrough shows the running application with sample field notes, simulated extraction results, and simulated submissions.

## The problem

Field notes often mix historical narratives, source links, and attachments. Small research teams need a way to assign those materials to a case before comparing cases across geography, chronology, or cultural dimensions.

## What you can do

| Research task | Workflow |
| --- | --- |
| Organize source material | Paste text or extract text from a supported document, review AI-suggested link titles and URLs, and import selected material into a case. Attachments can be uploaded separately. |
| Explore cases | Filter the case library, inspect detailed records, and explore geographic views and historical timelines. |
| Compare cultural dimensions | Examine architecture, food, language, life-cycle rituals, religious beliefs, and arts. |
| Prepare handoff material | Export Excel workbooks by case or module and generate PDF reports. |

## How it works

The resource import flow separates extraction from persistence. The API returns candidate links, filters for HTTP(S) prefixes, and deduplicates exact URL strings in the extraction response. Researchers can correct titles, URLs, and categories, add or remove rows, and confirm the destination case before saving. The application submits complete rows individually and reports aggregate submission outcomes.

![The implemented case library interface](assets/04-case-library.png)

*Case library shown with the repository’s bundled sample data.*

## Run locally

Use Node.js with npm and a MySQL instance. From the repository root:

```bash
npm ci
```

1. Copy `.env.example` to `.env` and configure the MySQL connection and `JWT_SECRET`.
2. Initialize a dedicated development database with the case schema and the relevant feature schemas under `sql/`. Inspect the SQL before importing it. The repository includes a case dataset in `sql/han_immigrant_island.sql` and a development user seed in `sql/analytics_auth_users.sql`.
3. Set `DEEPSEEK_API_KEY` to enable AI-assisted extraction. Map and geocoding options are documented in `.env.example`. Background-derived tables have separate initialization and sync steps documented in the same file.
4. Start the frontend and API:

   ```bash
   npm run dev
   ```

Vite forwards `/api`, `/datas`, and `/uploads` to the API server. Run `npm run build` to check TypeScript and build the frontend.

## Architecture

- **Web application** uses React, TypeScript, Vite, and Ant Design.
- **Maps and charts** use Leaflet and ECharts.
- **API and storage** use Express and MySQL, with JWT-based sessions.

## Commercial pilot

A first customer to test is a small heritage documentation team or research group with a defined backlog and an upcoming reporting deadline. A fixed-scope deployment and onboarding engagement could cover one batch of source material, category configuration, and a report handoff.

A pilot would compare time per reviewed document, missed or misfiled links, and rework against the team's manual process. The graduation project demonstrates the workflow. Paid demand and productivity gains remain unvalidated.
