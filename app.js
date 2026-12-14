'use strict';

const { readFileSync } = require('node:fs');
const path = require('node:path');
const express = require('express');
const { Counter, Registry, collectDefaultMetrics } = require('prom-client');

const page = readFileSync(path.join(__dirname, 'views', 'index.html'), 'utf8');
const version = readFileSync(path.join(__dirname, 'VERSION'), 'utf8').trim();
const htmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function createMemoryStore() {
  const votes = { cats: 0, dogs: 0 };
  return {
    read: () => ({ ...votes }),
    increment(choice) {
      votes[choice] += 1;
      return { ...votes };
    }
  };
}

function createApp({ title, appVersion, store = createMemoryStore() } = {}) {
  const app = express();
  app.disable('x-powered-by');

  const registry = new Registry();
  collectDefaultMetrics({ register: registry });
  const requests = new Counter({
    name: 'http_requests_total',
    help: 'Completed HTTP requests by method, route, and status code',
    labelNames: ['method', 'route', 'status_code'],
    registers: [registry]
  });

  const pageValues = {
    APP_TITLE: title || 'Cats vs Dogs',
    APP_VERSION: appVersion || version
  };
  const html = page.replace(/\{\{(APP_TITLE|APP_VERSION)\}\}/g, (_, key) =>
    pageValues[key].replace(/[&<>"']/g, (character) => htmlEntities[character])
  );

  app.use((req, res, next) => {
    res.on('finish', () => {
      requests.inc({
        method: req.method,
        route: req.route?.path || (req.path.startsWith('/assets/') ? '/assets' : 'unmatched'),
        status_code: res.statusCode
      });
    });
    next();
  });

  app.get('/', (_req, res) => res.type('html').send(html));
  app.use('/assets', express.static(path.join(__dirname, 'public')));
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  app.get('/metrics', async (_req, res) => {
    res.set('Content-Type', registry.contentType).send(await registry.metrics());
  });
  app.get('/api/votes', async (_req, res) => {
    res.set('Cache-Control', 'no-store').json(await store.read());
  });
  app.post('/api/vote', express.json({ limit: '1kb' }), async (req, res) => {
    const choice = req.body?.choice;
    if (choice !== 'cats' && choice !== 'dogs') {
      return res.status(400).json({ error: 'Choose cats or dogs.' });
    }
    res.json(await store.increment(choice));
  });

  app.use((_req, res) => res.status(404).json({ error: 'Not found.' }));
  app.use((error, _req, res, _next) => {
    if (error.status === 400 || error.status === 413) {
      return res.status(error.status).json({ error: 'Invalid request body.' });
    }
    console.error('Failed to handle an application request.');
    res.status(500).json({ error: 'Something went wrong.' });
  });

  return app;
}

module.exports = { createApp };
