# Quick start

Gather at least three people. There is no player cap. Give each player a phone or a separate browser profile so everyone can keep their role card private. Use a voice call or play in person.

## Start a local game

Run these commands from the repository root with Bun 1.4.5.

```sh
bun install --frozen-lockfile
bun run build
bun start
```

Open [http://localhost:3000/](http://localhost:3000/), enter a name and create a room. Friends on the same network should replace `localhost` with the host computer’s LAN address. Two tabs in the same browser profile share a player identity.

- [Learn how to play](./gameplay.md) and set up a round with Fools.
- [Connect an AI player](./mcp.md) through MCP.
- [Deploy the game](./deployment.md) behind a reverse proxy.
- [Add a language](./localization.md) with JSON files.

## Work on the code

`bun run dev` builds the client and watches the server. Rebuild the client and restart after changing the frontend. The server listens on `0.0.0.0:3000` by default. Set `HOST=127.0.0.1` to restrict access to your computer.

```sh
bun lint
bun fmt
bun run check
bun test
```

| Source                                                                            | What it does                                                         |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| [client/](https://github.com/aooen/spyfall/tree/master/client)                    | Svelte screens, browser sync and personal notes                      |
| [server/engine.ts](https://github.com/aooen/spyfall/blob/master/server/engine.ts) | Cards, game phases, ballots, outcomes and player-specific views      |
| [server/app.ts](https://github.com/aooen/spyfall/blob/master/server/app.ts)       | HTTP API, SQLite transactions, action deduplication and long polling |
| [scripts/build.ts](https://github.com/aooen/spyfall/blob/master/scripts/build.ts) | Svelte and Tailwind CSS compilation with Bun                         |
| [tests/](https://github.com/aooen/spyfall/tree/master/tests)                      | HTTP behavior, recovery and screen rendering                         |

## Build this guide

The game itself needs only Bun. To serve the Docusaurus site locally, also install Node.js 22 or newer. From the repository root run `bun run docs:build` and restart the server. Open `/docs/` for English or `/docs/ko/` for Korean. Both routes follow `BASE_PATH`. The Docker image includes the guide.

Edit English pages in `website/docs/` and Korean translations in `website/i18n/ko/docusaurus-plugin-content-docs/current/`. Rebuild and restart to see changes.
