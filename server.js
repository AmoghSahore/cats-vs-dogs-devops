'use strict';

const { MongoClient } = require('mongodb');
const { createApp } = require('./app');

const { APP_TITLE, APP_VERSION, DB_PASSWORD, MONGO_URI } = process.env;
const passwordPlaceholder = '${DB_PASSWORD}';

function createMongoStore(collection) {
  const filter = { _id: 'totals' };
  const counts = (document) => ({ cats: document?.cats ?? 0, dogs: document?.dogs ?? 0 });
  return {
    async read() {
      return counts(await collection.findOne(filter));
    },
    async increment(choice) {
      const document = await collection.findOneAndUpdate(
        filter,
        { $inc: { [choice]: 1 } },
        { upsert: true, returnDocument: 'after' }
      );
      return counts(document);
    }
  };
}

async function start() {
  let client;
  let store;
  if (MONGO_URI) {
    if (MONGO_URI.includes(passwordPlaceholder) && !DB_PASSWORD) {
      throw new Error('MongoDB password is missing');
    }
    const uri = MONGO_URI.replace(passwordPlaceholder, () => encodeURIComponent(DB_PASSWORD));
    client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    try {
      await client.connect();
      await client.db().command({ ping: 1 });
    } catch (error) {
      await client.close();
      throw error;
    }
    store = createMongoStore(client.db().collection('votes'));
  }

  const app = createApp({ title: APP_TITLE, appVersion: APP_VERSION, store });
  const server = app.listen(3000, '0.0.0.0', () => {
    console.log(`Listening on 0.0.0.0:3000 (${MONGO_URI ? 'MongoDB' : 'in-memory'} votes)`);
  });
  server.on('error', async () => {
    console.error('Could not listen on port 3000.');
    await client?.close();
    process.exitCode = 1;
  });
  const stop = () => server.close(async () => { await client?.close(); });
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
}

start().catch(() => {
  console.error('Application startup failed. Check the MongoDB connection settings.');
  process.exitCode = 1;
});
