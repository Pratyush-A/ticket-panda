import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { migrate } from './db/migrate.js';
import { createPool } from './db/pool.js';

const config = loadConfig();
const db = createPool(config.databaseUrl);
await migrate(db);

const port = Number(process.env.PORT ?? 4000);
createApp({ db, config }).listen(port, () => {
  console.log(`TicketPanda API listening on ${port}`);
});
