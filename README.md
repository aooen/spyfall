# Spyfall

[한국어](README.ko.md)

Play a game of social deduction with three or more players, with no fixed player limit. Open a room on your phone, check your private card, then ask each other questions to find the spy without giving away your location.

## Quick start

```sh
bun install --frozen-lockfile
bun run build
bun start
```

Open http://localhost:3000/ in your browser. To play together, open the host computer’s LAN address on each phone and join the same room.

Set `MCP_ENABLED=true` to let AI participants connect to `/mcp` via Streamable HTTP.

## License and credits

Original code © 2026 aooen, [MIT](LICENSE). [Location and job data](assets/ko.json) © 2014 Adriano, adapted from [adrianocola/spyfall](https://github.com/adrianocola/spyfall) under the [upstream MIT license](assets/LICENSE-spyfall.txt).
