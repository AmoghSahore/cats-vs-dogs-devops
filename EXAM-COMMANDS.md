# Cats vs Dogs exam commands

Use Git Bash on your computer for sections 1–2. Use a two-node Killercoda Kubernetes terminal for sections 3–9. Run the Compose exercise in a Docker-enabled Killercoda terminal for section 10. Allow the v1 and v2 builds to finish before starting the one-hour Kubernetes session.

## 1. Verify existing setup and publish v1

The GitHub repository `AmoghSahore/cats-vs-dogs-devops` and public Docker Hub repository `amoghsahore2/cats-vs-dogs` are already set up. The Docker Hub token has been generated, `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` are stored in GitHub Actions repository secrets, and `DEPLOY_ENABLED` starts at `false`.

Open Git Bash in the project directory. Use an authenticated GitHub CLI session for the GitHub checks below. If `gh` is unavailable, install it and sign in with `gh auth login`. If local Git needs HTTPS credentials, `gh auth setup-git` lets it use that session. [GitHub CLI downloads](https://cli.github.com/)

```bash
GITHUB_REPO='AmoghSahore/cats-vs-dogs-devops'
gh auth status --hostname github.com
gh repo view "$GITHUB_REPO" --json nameWithOwner,visibility
gh secret list --repo "$GITHUB_REPO"
gh variable get DEPLOY_ENABLED --repo "$GITHUB_REPO" --json value --jq .value
git status --short
git ls-remote --heads origin
cat VERSION
```

Confirm both secret names are listed, the variable reads `false`, and `VERSION` reads `v1`. Run the first-push block when `git ls-remote --heads origin` succeeds and lists no branches. If it lists branches, inspect the existing history before the first push.

```bash
if [ "$(git branch --show-current)" = master ]; then
  git branch -m main
fi
git add .
git status --short
git commit -m "Build Cats vs Dogs DevOps exam project"
git push -u origin main
```

GitHub's Ubuntu runner handles the tests, Docker build and publish steps. Paste this helper in the same terminal to wait for the current commit's workflow and show each job's conclusion.

```bash
watch_push() {
  local commit run_id attempt
  commit=$(git rev-parse HEAD)
  for attempt in {1..30}; do
    run_id=$(gh run list --repo "$GITHUB_REPO" --commit "$commit" --event push \
      --limit 1 --json databaseId --jq '.[0].databaseId // empty')
    if [ -n "$run_id" ]; then
      gh run watch "$run_id" --repo "$GITHUB_REPO" --exit-status || return $?
      gh run view "$run_id" --repo "$GITHUB_REPO" --json jobs \
        --jq '.jobs[] | [.name, .conclusion] | @tsv'
      return $?
    fi
    sleep 2
  done
  printf 'No workflow found for %s\n' "$commit" >&2
  return 1
}

watch_push
```

**Screenshot 1.** Capture the successful build job, the skipped **Deploy to Killercoda** job, and the `v1` and SHA tags on Docker Hub.

For registry-side SHA tag protection, Docker Hub supports **Specific tags are immutable** under the image repository's **Settings → General**. Use `^[0-9a-f]{40}$` to protect SHA tags and keep release tags such as `v2` movable. [Docker Hub tag immutability](https://docs.docker.com/docker-hub/repos/manage/hub-images/immutable-tags/)

## 2. Publish v2 through a pull request

Start this exam exercise after the v1 workflow and screenshot are complete. The current project is still on v1.

```bash
git switch -c feature/v2-poll
printf 'v2\n' > VERSION
sed -i 's/Pick your favorite and see how the votes add up./The pet poll is back! Cast your vote below./' views/index.html
npm test
npm run build
git add VERSION views/index.html
git commit -m "Release v2 with updated poll copy"
git push -u origin feature/v2-poll
PR_URL=$(gh pr create --repo "$GITHUB_REPO" --base main --head feature/v2-poll \
  --title 'Release Cats vs Dogs v2' --body 'Bump VERSION to v2 and update the visible poll prompt.')
printf '%s\n' "$PR_URL"
watch_push
```

**Screenshot 2.** Capture the pull request diff and successful feature-branch workflow. After it passes, merge the GitHub pull request and wait for the new main run to publish `v2`.

```bash
gh pr merge "$PR_URL" --repo "$GITHUB_REPO" --merge
git switch main
git pull --ff-only origin main
watch_push
```

**Screenshot 3.** Capture the merged PR and the `v2` Docker Hub tag.

## 3. Deploy v1 on Killercoda and verify two replicas

Open a two-node Kubernetes session. Keep one terminal for these commands so its shell variables and port-forward PIDs remain available. Use the lab's port access menu to open the named ports in the browser.

If the GitHub repository is private, authenticate at Git's HTTPS prompts in Killercoda. Enter your GitHub username and a GitHub personal access token with read access to this repository when Git asks for a password. This applies to cloning here and pulling later. [GitHub HTTPS authentication](https://docs.github.com/en/get-started/git-basics/about-remote-repositories#cloning-with-https-urls)

```bash
GITHUB_REPO='AmoghSahore/cats-vs-dogs-devops'
IMAGE='amoghsahore2/cats-vs-dogs'
kubectl get nodes
git clone "https://github.com/$GITHUB_REPO.git" cats-vs-dogs-devops
cd cats-vs-dogs-devops

kubectl -n default apply -f k8s/configmap.yaml -f k8s/secret.yaml -f k8s/service.yaml
kubectl -n default apply -f k8s/deployment.yaml
kubectl -n default rollout status deployment/cats-vs-dogs --timeout=180s
kubectl -n default get deployment cats-vs-dogs
kubectl -n default get pods -l app.kubernetes.io/name=cats-vs-dogs -o wide
kubectl -n default get service cats-vs-dogs

kubectl -n default port-forward --address 0.0.0.0 svc/cats-vs-dogs 8080:80 > /tmp/cats-app-forward.log 2>&1 &
APP_FORWARD_PID=$!
curl -fsS --retry 10 --retry-delay 1 --retry-connrefused http://127.0.0.1:8080/health
```

**Screenshot 4.** Capture `2/2` ready replicas, the NodePort Service and the browser on port `8080` showing `Version v1` after voting.

## 4. Scale to four, roll out v2 and verify injected values

```bash
kubectl -n default scale deployment/cats-vs-dogs --replicas=4
kubectl -n default rollout status deployment/cats-vs-dogs --timeout=180s
kubectl -n default get deployment cats-vs-dogs
kubectl -n default get pods -l app.kubernetes.io/name=cats-vs-dogs
```

**Screenshot 5.** Capture the deployment with `4/4` ready replicas.

```bash
kubectl -n default set image deployment/cats-vs-dogs "app=$IMAGE:v2"
kubectl -n default rollout status deployment/cats-vs-dogs --timeout=180s
kubectl -n default rollout history deployment/cats-vs-dogs
kubectl -n default get deployment cats-vs-dogs -o jsonpath='{.spec.template.spec.containers[0].image}{"\n"}'

kubectl -n default get configmap cats-vs-dogs-config -o jsonpath='{.data.APP_TITLE}{"\n"}'
kubectl -n default exec deployment/cats-vs-dogs -c app -- node -e \
  'const { APP_TITLE, DB_PASSWORD } = process.env; if (!APP_TITLE || !DB_PASSWORD) process.exit(1); console.log("APP_TITLE=" + APP_TITLE); console.log("DB_PASSWORD is set");'

kill "$APP_FORWARD_PID" 2>/dev/null || true
wait "$APP_FORWARD_PID" 2>/dev/null || true
kubectl -n default port-forward --address 0.0.0.0 svc/cats-vs-dogs 8080:80 > /tmp/cats-app-forward.log 2>&1 &
APP_FORWARD_PID=$!
curl -fsS --retry 10 --retry-delay 1 --retry-connrefused http://127.0.0.1:8080/ | grep 'Version v2'
```

**Screenshot 6.** Capture the rolling update, the v2 image, the ConfigMap and Secret presence check, and the changed page on port `8080`.

## 5. Run the Job and observe a scheduled CronJob run

```bash
kubectl -n default apply -f k8s/job.yaml -f k8s/cronjob.yaml
kubectl -n default wait --for=condition=complete job/cats-vs-dogs-health --timeout=90s
kubectl -n default logs job/cats-vs-dogs-health

CRON_JOB=''
for attempt in {1..20}; do
  CRON_JOB=$(kubectl -n default get jobs --sort-by=.metadata.creationTimestamp -o name \
    | grep -E '/cats-vs-dogs-maintenance-[0-9]+$' | tail -n 1)
  [ -n "$CRON_JOB" ] && break
  sleep 5
done
kubectl -n default wait --for=condition=complete "$CRON_JOB" --timeout=60s
kubectl -n default logs "$CRON_JOB"
kubectl -n default get jobs,cronjobs
```

**Screenshot 7.** Capture the completed one-time Job, the minute schedule, and the output from both health checks.

## 6. Install and upgrade Helm in `helm-demo`

```bash
if ! command -v helm >/dev/null; then
  HELM_TOOLS=$(mktemp -d)
  curl -fsSLo "$HELM_TOOLS/helm.tgz" https://get.helm.sh/helm-v3.19.0-linux-amd64.tar.gz
  tar -xzf "$HELM_TOOLS/helm.tgz" -C "$HELM_TOOLS"
  export PATH="$HELM_TOOLS/linux-amd64:$PATH"
fi

helm lint helm/cats-vs-dogs
helm upgrade --install cats-vs-dogs helm/cats-vs-dogs -n helm-demo --create-namespace \
  --set-string image.repository="$IMAGE" --set-string image.tag=v2 \
  --set replicaCount=1 --wait --timeout 2m
CHECKSUM_BEFORE=$(kubectl -n helm-demo get deployment cats-vs-dogs \
  -o go-template='{{index .spec.template.metadata.annotations "checksum/config"}}')

helm upgrade cats-vs-dogs helm/cats-vs-dogs -n helm-demo --reuse-values \
  --set-string appTitle='Cats vs Dogs via Helm' --wait --timeout 2m
kubectl -n helm-demo rollout status deployment/cats-vs-dogs --timeout=120s
CHECKSUM_AFTER=$(kubectl -n helm-demo get deployment cats-vs-dogs \
  -o go-template='{{index .spec.template.metadata.annotations "checksum/config"}}')
test "$CHECKSUM_BEFORE" != "$CHECKSUM_AFTER" && printf 'ConfigMap checksum changed\n'
helm history cats-vs-dogs -n helm-demo
kubectl -n helm-demo get deployments,pods,services

kubectl -n helm-demo port-forward --address 0.0.0.0 svc/cats-vs-dogs 8081:80 > /tmp/cats-helm-forward.log 2>&1 &
curl -fsS --retry 10 --retry-delay 1 --retry-connrefused http://127.0.0.1:8081/ | grep '<h1>'
```

**Screenshot 8.** Capture both Helm revisions, the ClusterIP Service, the checksum check and the upgraded title on port `8081`.

## 7. Register the Killercoda runner and deploy a new commit

On GitHub, open the repository's **Settings → Actions → Runners → New self-hosted runner**. Select Linux and x64. Copy the runner archive URL and the registration token from the generated commands. Paste both when prompted in Killercoda. The runner inherits this terminal's working Kubernetes context. Registering it as ephemeral gives the exam deployment one job.

```bash
kubectl -n default get deployment cats-vs-dogs
uname -m
PROJECT_DIR=$PWD
mkdir -p "$PROJECT_DIR/actions-runner"
cd "$PROJECT_DIR/actions-runner"

read -rp 'GitHub Linux x64 runner archive URL: ' RUNNER_URL
curl -fsSL "$RUNNER_URL" -o runner.tar.gz
tar -xzf runner.tar.gz
export RUNNER_ALLOW_RUNASROOT=1
read -rsp 'GitHub runner registration token: ' RUNNER_TOKEN; printf '\n'
./config.sh --url "https://github.com/$GITHUB_REPO" --token "$RUNNER_TOKEN" \
  --labels killercoda --name "killercoda-$(hostname)" --unattended --ephemeral
unset RUNNER_TOKEN
nohup ./run.sh > /tmp/cats-actions-runner.log 2>&1 </dev/null &
cd "$PROJECT_DIR"
tail -n 15 /tmp/cats-actions-runner.log
```

Wait for GitHub's runner list to show the `killercoda` runner as online. If the runner reports missing .NET libraries, run `./bin/installdependencies.sh` from `actions-runner/` as root, then repeat registration or startup as needed.

In your **local Git Bash** terminal from section 1, enable deployment and push a new commit. An empty commit is sufficient for a deployment trigger and keeps the displayed release at `v2`.

```bash
gh variable set DEPLOY_ENABLED --repo "$GITHUB_REPO" --body true
git switch main
git pull --ff-only origin main
git commit --allow-empty -m "Trigger Killercoda SHA deployment"
git push origin main
watch_push
gh variable set DEPLOY_ENABLED --repo "$GITHUB_REPO" --body false
```

Back in Killercoda, check the live deployment. The version tag remains `v2` in the UI and the Deployment image ends in the full Git commit SHA.

```bash
git pull --ff-only origin main
EXPECTED_IMAGE="$IMAGE:$(git rev-parse HEAD)"
DEPLOYED_IMAGE=$(kubectl -n default get deployment cats-vs-dogs -o jsonpath='{.spec.template.spec.containers[0].image}')
printf 'Deployed image: %s\n' "$DEPLOYED_IMAGE"
test "$DEPLOYED_IMAGE" = "$EXPECTED_IMAGE" && printf 'Deployment matches the commit SHA\n'
kubectl -n default get deployments,pods -l app.kubernetes.io/name=cats-vs-dogs
```

**Screenshot 9.** Capture the Actions deployment job and Killercoda's exact SHA image verification.

## 8. Start monitoring, forward ports and generate requests

```bash
kubectl -n default apply -f monitoring/
for deployment in alert-webhook alertmanager prometheus grafana; do
  kubectl -n default rollout status "deployment/$deployment" --timeout=180s
done
kubectl -n default get deployments,services

kill "$APP_FORWARD_PID" 2>/dev/null || true
wait "$APP_FORWARD_PID" 2>/dev/null || true
kubectl -n default port-forward --address 0.0.0.0 svc/cats-vs-dogs 8080:80 > /tmp/cats-app-forward.log 2>&1 &
APP_FORWARD_PID=$!
kubectl -n default port-forward --address 0.0.0.0 svc/prometheus 9090:9090 > /tmp/cats-prometheus-forward.log 2>&1 &
kubectl -n default port-forward --address 0.0.0.0 svc/alertmanager 9093:9093 > /tmp/cats-alertmanager-forward.log 2>&1 &
kubectl -n default port-forward --address 0.0.0.0 svc/grafana 3001:3000 > /tmp/cats-grafana-forward.log 2>&1 &
kubectl -n default port-forward --address 0.0.0.0 svc/alert-webhook 8082:8080 > /tmp/cats-webhook-forward.log 2>&1 &

curl -fsS --retry 10 --retry-delay 1 --retry-connrefused http://127.0.0.1:8080/health
for i in {1..30}; do
  curl -fsS http://127.0.0.1:8080/api/votes > /dev/null
  curl -fsS -X POST http://127.0.0.1:8080/api/vote \
    -H 'Content-Type: application/json' -d '{"choice":"cats"}' > /dev/null
  sleep 1
done
curl -fsS http://127.0.0.1:8080/api/votes
curl -fsS http://127.0.0.1:8080/metrics | grep -E '^(process_cpu_seconds_total|process_resident_memory_bytes|http_requests_total)'
```

Open the app on `8080`, Prometheus on `9090` at `/targets`, Alertmanager on `9093`, and Grafana on `3001` at `/d/cats-vs-dogs/cats-vs-dogs-monitoring`. Grafana opens with Viewer access. Traffic takes at least two scrapes to show a request rate.

**Screenshot 10.** Capture Prometheus showing the application Service and Pod targets up, and Grafana showing the four panels after generating traffic.

## 9. Simulate failure, verify the alert and restore four replicas

```bash
kubectl -n default scale deployment/cats-vs-dogs --replicas=0
kubectl -n default rollout status deployment/cats-vs-dogs --timeout=90s
kubectl -n default get deployment cats-vs-dogs
curl -fsS http://127.0.0.1:8082/health

for attempt in {1..18}; do
  if kubectl -n default logs deployment/alert-webhook --since=3m \
    | grep -E '"status":"firing".*"name":"ApplicationDown"'; then
    break
  fi
  sleep 5
done
curl -fsSG http://127.0.0.1:9090/api/v1/query --data-urlencode 'query=up{job="cats-vs-dogs"}'; printf '\n'
curl -fsS http://127.0.0.1:9090/api/v1/alerts; printf '\n'
curl -fsS http://127.0.0.1:9093/api/v2/alerts; printf '\n'
kubectl -n default logs deployment/alert-webhook --since=3m
```

**Screenshot 11.** Capture zero app replicas, the firing `ApplicationDown` rule at Prometheus `/alerts`, the alert in Alertmanager, and the separate receiver's firing log. The Grafana availability panel should show **Down** during the outage.

```bash
kubectl -n default scale deployment/cats-vs-dogs --replicas=4
kubectl -n default rollout status deployment/cats-vs-dogs --timeout=180s
kubectl -n default get deployment cats-vs-dogs

kill "$APP_FORWARD_PID" 2>/dev/null || true
wait "$APP_FORWARD_PID" 2>/dev/null || true
kubectl -n default port-forward --address 0.0.0.0 svc/cats-vs-dogs 8080:80 > /tmp/cats-app-forward.log 2>&1 &
APP_FORWARD_PID=$!
curl -fsS --retry 10 --retry-delay 1 --retry-connrefused http://127.0.0.1:8080/health
for attempt in {1..12}; do
  if kubectl -n default logs deployment/alert-webhook --since=3m \
    | grep -E '"status":"resolved".*"name":"ApplicationDown"'; then
    break
  fi
  sleep 5
done
```

**Screenshot 12.** Capture `4/4` ready replicas and the resolved webhook message or Grafana's recovered **Up** status.

## 10. Run Compose in a Docker-enabled Killercoda terminal

Use the existing checkout if the Kubernetes terminal has Docker and Docker Compose. Otherwise open a Docker-enabled Killercoda playground and clone the GitHub repository there. For a private repository, use the same HTTPS authentication as in section 3. Run the commands from the project root.

```bash
# Run these two lines only in a fresh playground without the checkout.
GITHUB_REPO='AmoghSahore/cats-vs-dogs-devops'
git clone "https://github.com/$GITHUB_REPO.git" cats-vs-dogs-devops && cd cats-vs-dogs-devops
```

```bash
docker info --format '{{.ServerVersion}}'
docker compose version
docker compose up -d --build --wait
docker compose ps
docker network inspect cats-vs-dogs-devops_pets --format '{{.Driver}} {{range .Containers}}{{.Name}} {{end}}'
docker volume inspect cats-vs-dogs-devops_mongo-data --format '{{.Name}} {{.Driver}}'

curl -fsS --retry 10 --retry-delay 1 --retry-connrefused http://127.0.0.1:3000/health
curl -fsS -X POST http://127.0.0.1:3000/api/vote \
  -H 'Content-Type: application/json' -d '{"choice":"dogs"}'; printf '\n'
docker compose exec -T mongo mongosh --quiet mongodb://localhost:27017/cats_vs_dogs \
  --eval 'db.votes.findOne({_id: "totals"})'

docker compose down
docker compose up -d --wait
curl -fsS --retry 10 --retry-delay 1 --retry-connrefused http://127.0.0.1:3000/api/votes; printf '\n'
```

**Screenshot 13.** Capture the healthy MongoDB container, both containers on the bridge network, the named volume and the vote count retained after container recreation. The Compose app is also available through the playground's port `3000`.
