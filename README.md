# Spyfall

[한국어](README.ko.md) · [Documentation](https://ro.me.kr/spy/docs/) · [How to play](https://ro.me.kr/spy/docs/gameplay/) · [Development prompts](PROMPTS.md)

A self-hosted social deduction game for **three or more players**. There is no fixed player limit. Check your card on your phone, ask questions out loud and vote for the spy. Can you prove you know the location without giving it away?

|                        Lobby                        |                Private role card                 |                     Anonymous vote                      |
| :-------------------------------------------------: | :----------------------------------------------: | :-----------------------------------------------------: |
| ![Room settings and players](screenshots/lobby.png) | ![A player's private card](screenshots/card.png) | ![The ballot and voting progress](screenshots/vote.png) |

- **Mobile play.** Join from a browser without an account. Keep private notes and reconnect to your seat after your phone goes to sleep.
- **The Fool.** A Fool sees a convincing card for the wrong location. Add Fools alongside spies or replace the spies entirely.
- **AI players.** Connect an agent through the optional [Model Context Protocol (MCP) server](https://ro.me.kr/spy/docs/mcp/). It can read its own card, vote and guess a location. A human hosts the room.
- **English and Korean.** Each player can switch languages on the name screen. The game uses the browser’s preferred supported language and falls back to English by default.

## Quick start

Install [Bun](https://bun.sh/) (tested with 1.4.5), then run the following commands.

```sh
git clone https://github.com/aooen/spyfall.git
cd spyfall
bun install --frozen-lockfile
bun run build
bun start
```

Open [localhost:3000](http://localhost:3000/), enter a name and create a room. **To try a round on one PC**, join the same room under two more names using separate browser profiles. Tabs in the same profile share a seat. Start the round once all three players are in the lobby.

Playing with friends? On the same Wi-Fi network, open `http://<your-PC-LAN-IP>:3000/` on each phone. Keep the server running while you play.

## Hosting and development

One Bun + Hono server serves the Svelte client and game API. SQLite stores rooms and rounds. No configuration file is required for local play.

- [Deployment](https://ro.me.kr/spy/docs/deployment/) covers Docker Compose, HTTPS, persistent storage and hosting under `BASE_PATH`. See [.env.example](.env.example) for settings.
- [AI players](https://ro.me.kr/spy/docs/mcp/) explains how to enable `MCP_ENABLED=true`, restrict access and connect a Streamable HTTP client.
- [Localization](https://ro.me.kr/spy/docs/localization/) shows how to add a language using JSON files and set the build-time fallback with `PUBLIC_DEFAULT_LOCALE`.

Run `bun lint`, `bun fmt`, `bun run check` and `bun test` when making changes. To preview the Docusaurus guides locally, install Node.js 22 or newer, run `bun run docs:build`, then start or restart the server. Open [localhost:3000/docs/](http://localhost:3000/docs/) with the default settings.

## License and credits

The code and documentation in this repository are licensed under the [MIT License](LICENSE); the third-party assets below and external dependencies remain under their respective licenses.

The location and job lists in [assets/](assets/) come from [adrianocola/spyfall](https://github.com/adrianocola/spyfall). The original data is © 2014 Adriano and retains its [own MIT license notice](assets/LICENSE-spyfall.txt). The [Korean catalog](assets/ko.json) adapts the upstream Korean data. The [English catalog](assets/en.json) translates the same 52 locations and 439 job entries so players in one room see matching cards.

This is an unofficial, non-commercial open-source project inspired by the board game _Spyfall_ (Alexandr Ushan / Hobby World) and is not affiliated with or endorsed by its creator or publisher. We respect trademark rights in the United States and other jurisdictions; the repository name `spyfall` is used merely as a codename, and we are happy to rename the project upon request from the rights holder.
