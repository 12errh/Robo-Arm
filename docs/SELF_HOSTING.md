# Self-Hosting RoboVerse

RoboVerse is a single-page Next.js app with no database, no API routes, no
accounts, and no external service calls. Every model, HDRI, WASM runtime, and
library it needs is served from the app's own `public/` folder, so a school or
lab can run it on its own hardware or private cloud.

> **HTTPS matters:** browsers only expose the webcam (`getUserMedia`) in a secure
> context. Use HTTPS for any non-localhost deployment, or tell learners to use
> the virtual hand pad on plain HTTP. Everything except the optional webcam
> works over HTTP.

## Requirements

| Option | Needs |
|---|---|
| Docker (recommended) | Docker Engine 24+ with Compose v2 |
| Node standalone or `next start` | Node.js 20+ and [Bun](https://bun.sh) 1.4+ for building |
| Reverse proxy (optional) | Caddy or Nginx for TLS termination |

No environment variables, API keys, or secrets are required. The only runtime
settings are the optional `PORT` and `HOSTNAME` variables for the standalone
server (see [Configuration](#configuration)).

## Option 1 — Docker Compose (recommended)

From the repository root:

```bash
docker compose up -d --build
```

Open `http://localhost:3000`. The container runs as the non-root `nextjs` user,
exposes port 3000, and includes a healthcheck against `/`.

Useful commands:

```bash
docker compose logs -f          # follow application logs
docker compose ps               # show status and health
docker compose pull             # if using a prebuilt image
docker compose up -d --build    # rebuild after updating the source
docker compose down             # stop and remove the container
```

Change the host port without editing the compose file:

```bash
ROBOVERSE_PORT=8080 docker compose up -d --build
```

## Option 2 — Docker without Compose

```bash
docker build -t roboverse:1.0.0 .
docker run -d \
  --name roboverse \
  --restart unless-stopped \
  -p 3000:3000 \
  roboverse:1.0.0
```

The image is a multi-stage build: Bun installs dependencies and runs
`next build`, then only the minimal Next.js standalone server, static assets,
and `public/` files are copied into a Node 22 Alpine runtime image.

## Option 3 — Node.js standalone server

Build on the server (or on a machine with the same OS/architecture):

```bash
bun install --frozen-lockfile
bun run build
```

`next.config.ts` sets `output: 'standalone'`, so the build produces a
self-contained server in `.next/standalone/`. Copy the static files into it,
then run it:

```bash
cp -r public .next/standalone/public
mkdir -p .next/standalone/.next
cp -r .next/static .next/standalone/.next/static

NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 node .next/standalone/server.js
```

Open `http://localhost:3000`. The standalone directory can be moved to another
host with Node.js 20+ and started with `node server.js`.

For a quick trial without copying static files, `bun run start` (or
`npm run start` after `npm run build`) also serves the production build from
the repository root.

## Option 4 — Node.js on a server with systemd

1. Build and assemble the standalone bundle as shown in Option 3, then copy
   it to `/opt/roboverse` (for example with `rsync -a .next/standalone/
   /opt/roboverse/` after copying `public` and `.next/static` into it).
2. Create a dedicated user:

   ```bash
   sudo useradd --system --home /opt/roboverse --shell /usr/sbin/nologin roboverse
   sudo chown -R roboverse:roboverse /opt/roboverse
   ```

3. Save `/etc/systemd/system/roboverse.service`:

   ```ini
   [Unit]
   Description=RoboVerse six-axis robot arm classroom
   After=network.target

   [Service]
   Type=simple
   User=roboverse
   Group=roboverse
   WorkingDirectory=/opt/roboverse
   Environment=NODE_ENV=production
   Environment=HOSTNAME=127.0.0.1
   Environment=PORT=3000
   ExecStart=/usr/bin/node server.js
   Restart=always
   RestartSec=5
   NoNewPrivileges=true
   PrivateTmp=true
   ProtectHome=true
   ProtectSystem=strict

   [Install]
   WantedBy=multi-user.target
   ```

4. Enable and start it:

   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable --now roboverse
   sudo systemctl status roboverse
   ```

Keep `HOSTNAME=127.0.0.1` while a reverse proxy terminates TLS on the same
host; use `0.0.0.0` if clients connect directly.

## HTTPS reverse proxy

Put Caddy or Nginx in front of the app so the webcam can work on school
networks.

### Caddy (automatic HTTPS)

```caddyfile
roboverse.example.edu {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3000
}
```

### Nginx

```nginx
server {
    listen 80;
    server_name roboverse.example.edu;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    http2 on;
    server_name roboverse.example.edu;

    ssl_certificate     /etc/letsencrypt/live/roboverse.example.edu/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/roboverse.example.edu/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## Configuration

| Variable | Default | Used by | Purpose |
|---|---|---|---|
| `PORT` | `3000` | standalone `server.js`, Docker | Port the Node server listens on |
| `HOSTNAME` | `0.0.0.0` | standalone `server.js`, Docker | Interface to bind (`127.0.0.1` when proxying locally) |
| `NODE_ENV` | `production` | Node | Set to `production` for deployments |
| `NEXT_TELEMETRY_DISABLED` | `1` in image | `next build` / server | Opt out of Next.js CLI telemetry |

`.env.example` documents the optional values. There are no secrets to manage:
mission progress and camera consent stay in each visitor's browser
(`localStorage` and session state), so the server is completely stateless and
needs no persistent volume.

## Vercel and other platforms

The repository includes everything Vercel needs; importing the GitHub repo
requires no environment variables or build settings. Any platform that can run
a Next.js standalone build or Docker container (Fly.io, Railway, Render,
Coolify, Kubernetes, a school VM) works the same way.

## Verify a deployment

```bash
curl -I http://localhost:3000/
```

Expect `HTTP/1.1 200 OK`. Then open the site in a browser and check:

- the 3D arm, workbench, and glTF model load after the welcome dialog;
- `GET /models/robot-arm.glb`, `/env/photo_studio_01_1k.hdr`,
  `/mediapipe/hand_landmarker.task`, and `/basis/basis_transcoder.wasm`
  return `200`;
- Mission 1 completes by moving a joint slider;
- on an HTTPS deployment, enabling the camera opens the consent dialog and
  the Hand tab shows a live preview; on HTTP the virtual pad still works.

## Updating and rollback

1. Pull the new release tag (for example `git fetch --tags && git checkout
   v1.0.0`).
2. Rebuild and restart (`docker compose up -d --build`, or repeat the build
   and copy steps for the standalone service).
3. To roll back, check out the previous tag and rebuild. The server stores no
   data, so there are no migrations or backups to restore.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Page loads unstyled or 404s on JS | Static assets are missing from the standalone bundle | Copy `public/` and `.next/static/` beside `server.js` |
| 3D scene is black or missing the GLB arm | `/models/robot-arm.glb` or `/env/...` not served | Verify `public/` was copied and requests return 200 |
| Camera button reports HTTPS needed | Site opened over plain HTTP on a LAN hostname/IP | Serve over HTTPS (Caddy/Nginx) or use `localhost`; virtual pad always works |
| Low FPS in a VM / remote desktop | Software WebGL (SwiftShader) renders on CPU | Use a machine with a hardware GPU or lower the browser window size |
| `EADDRINUSE` on startup | Port 3000 already in use | Set `PORT` / `ROBOVERSE_PORT` to a free port |
| Docker build fails at install | `bun.lock` out of sync with `package.json` | Run `bun install` locally and commit the updated lockfile |

## Privacy reminder for operators

RoboVerse has no analytics, accounts, or server-side storage. If you deploy it,
you are only hosting static assets and the rendered page; student progress
never reaches your server. If your organization requires a published privacy
notice, state that webcam frames are processed locally in the browser with
MediaPipe and never uploaded.
