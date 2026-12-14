# Cats vs Dogs DevOps

Cats vs Dogs is a Node.js 22 and Express voting app with a plain HTML, CSS and JavaScript interface. The repository includes Docker Compose, Kubernetes, Helm, GitHub Actions and a standalone Prometheus, Alertmanager and Grafana stack for a one-hour Killercoda exam.

Follow [EXAM-COMMANDS.md](EXAM-COMMANDS.md) for the copy-paste sequence and screenshot checkpoints. Complete the GitHub and Docker Hub preparation before starting the cluster timer.

## Run locally without Docker

```sh
npm ci
npm test
npm run build
npm start
```

Open `http://localhost:3000`. The server listens on `0.0.0.0:3000`. The build checks the syntax of the server, browser and test JavaScript.

| Variable | Behavior |
| --- | --- |
| `APP_TITLE` | Sets the browser tab and page title. Defaults to `Cats vs Dogs`. |
| `APP_VERSION` | Overrides the displayed version. By default the app reads `VERSION`, which is copied into each Docker image. |
| `MONGO_URI` | Enables persistent votes, for example `mongodb://mongo:27017/cats_vs_dogs` in Compose. Without it, counters live in each app process and reset on restart. A port-forward stays with one Pod while it is running. |
| `DB_PASSWORD` | Holds the optional database password. For authenticated MongoDB, the app replaces a literal `${DB_PASSWORD}` in `MONGO_URI` with the URL-encoded value. Kubernetes and Helm inject a demonstration value. |

| Method and path | Response |
| --- | --- |
| `GET /health` | `{"status":"ok"}` |
| `GET /metrics` | Prometheus process and HTTP metrics |
| `GET /api/votes` | Current `cats` and `dogs` counts |
| `POST /api/vote` | Accepts `{"choice":"cats"}` or `{"choice":"dogs"}` and returns updated counts. Invalid input returns HTTP 400. |

## Deployment layout

| Files | What they run |
| --- | --- |
| `Dockerfile`, `docker-compose.yml` | Node 22 Alpine and MongoDB 7 with an internal bridge network and a named MongoDB data volume. Compose publishes app port 3000. |
| `k8s/` | Two app replicas in `default`, a NodePort Service at `30080`, and health checks via a Job and a minute-scheduled CronJob. |
| `helm/cats-vs-dogs/` | A separate release in `helm-demo`, with a ClusterIP Service and a Pod rollout when the title ConfigMap changes. |
| `.github/workflows/ci-cd.yml` | Tests and builds on branch pushes and manual runs. The main branch also publishes `VERSION` and commit SHA tags to Docker Hub. When `DEPLOY_ENABLED` is `true`, the Killercoda runner deploys the commit SHA tag with its local `kubectl` context. |
| `monitoring/` | Prometheus on 9090, Alertmanager on 9093, Grafana on 3000 and a separate webhook receiver on 8080. Deploy these resources in `default`. Grafana is preconfigured for anonymous viewing in the lab. |

The Kubernetes Deployment and Helm chart default to `amoghsahore2/cats-vs-dogs:v1`. The exam runbook starts from the existing GitHub repository secrets and checks `DEPLOY_ENABLED` before the v1 push. The published version and SHA tags reference the same app build, whose displayed version comes from that commit's `VERSION` file.

Prometheus scrapes the application Service every five seconds. That target's `up` metric stays defined when all Pods are removed, so `ApplicationDown` can fire after 15 seconds. A headless Service lets Prometheus scrape each ready Pod independently for the dashboard's CPU, resident memory and request rates. Alertmanager sends firing and resolved notifications to the webhook receiver, which runs in its own Deployment.
