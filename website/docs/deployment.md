# Deploy with Docker Compose

This example serves the game at `https://ro.me.kr/spy/` and the guide at `https://ro.me.kr/spy/docs/`. Replace the hostname with your own. To serve from the domain root, omit `BASE_PATH` and remove `/spy` from these examples.

## Build and start

Clone the repository and add the following line to `.env` next to `compose.yaml`.

```dotenv
BASE_PATH=/spy
```

Run the following from the repository root. Docker builds both the client and the Docusaurus guide. No separate Bun or Node.js installation is required on the host.

```sh
docker compose up -d --build --wait
docker compose ps
curl -fsS http://127.0.0.1:3000/spy/health
```

Look for `ok`. Compose binds to the loopback interface by default. If you change only the path later, update both `.env` and the proxy, then run `docker compose up -d --no-build --wait`. The game and documentation both move with the prefix.

## Connect a reverse proxy

Point your domain to the proxy and enable HTTPS. **Forward the entire request path** including `/spy`. The app redirects `/spy` to `/spy/` and serves pages, static files, the API and documentation beneath that path.

### Nginx

Add these blocks inside the HTTPS `server` block. Keep `proxy_pass` free of a trailing slash to preserve the prefix.

```nginx
location = /spy {
    return 308 /spy/$is_args$args;
}
location ^~ /spy/ {
    proxy_pass http://127.0.0.1:3000;
    proxy_read_timeout 30s;
    proxy_cache off;
}
```

### Caddy

Add these lines inside the site block.

```caddyfile
@spy path /spy /spy/*
reverse_proxy @spy 127.0.0.1:3000
```

If the proxy runs in another container, put both services on one Docker network and use `spyfall:3000` as the upstream. A container’s loopback address points to itself.

Preserve the `Authorization` request header and the `X-Wait-Ms` response header. Disable caching for `/spy/api/*` and `/spy/mcp`. Long polls wait up to seven seconds, so allow a read timeout of about 30 seconds.

Verify `/spy/health`, `/spy/` and `/spy/docs/` over HTTPS. Give all players the same public URL. Anyone who can access the game can choose a name and join an open room. To restrict access, use a proxy policy that preserves the app’s own `Authorization` header.

## Configure the service

Copy [the sample environment file](https://github.com/aooen/spyfall/blob/master/.env.example) to `.env` or supply individual settings through the deployment environment.

| Setting                 | Default     | Purpose                                              |
| ----------------------- | ----------- | ---------------------------------------------------- |
| `BASE_PATH`             | `/`         | Runtime mount path for the game and guide            |
| `PUBLIC_DEFAULT_LOCALE` | `en`        | Build-time language fallback. Rebuild after changes. |
| `MCP_ENABLED`           | `false`     | Set to `true` for [AI players](./mcp.md).            |
| `MCP_API_KEY`           | Empty       | Shared Bearer key for the MCP endpoint               |
| `BIND_ADDRESS`          | `127.0.0.1` | Compose host interface                               |
| `PORT`                  | `3000`      | Host port. The container always listens on 3000.     |

When running Bun directly, `HOST` defaults to `0.0.0.0`, `PORT` to `3000` and `DB_PATH` to `data/spyfall.sqlite`.

## Operate and maintain

Run one app instance per SQLite volume. Compose mounts the named volume `spyfall-data` at `/data`. Reuse it to recover rooms and ongoing games when recreating the container. Changing the Compose project name may select a different volume. **`docker compose down -v` deletes volumes.**

| Task            | Command                                                         |
| --------------- | --------------------------------------------------------------- |
| Update          | `git pull --ff-only` then `docker compose up -d --build --wait` |
| Inspect logs    | `docker compose logs --tail 100 spyfall`                        |
| Stop or resume  | `docker compose stop` or `docker compose start`                 |
| Build the image | `docker compose build`                                          |

A participant checking state keeps the room and its seats active. Rooms with no activity for 24 hours expire. Detached player identities that have been idle for 24 hours and action receipts older than 24 hours are also eligible for cleanup.

Each server process allows up to 120 new players, including AI players, and 30 new rooms in a rolling 60-second window. For a public deployment, add per-IP request limits at the proxy and allow for normal long polling by multiple players on the same network.
