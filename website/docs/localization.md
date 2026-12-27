# Add a language

Players can use different languages in the same room. They share the same location IDs and job order.

## Select a language

1. A language chosen on the name screen takes priority. The browser remembers this choice for the site.
2. On a first visit, the server checks the browser’s `Accept-Language` preferences, including quality weights. A regional tag such as `ko-KR` can match `ko`.
3. If no supported language matches, the game uses `PUBLIC_DEFAULT_LOCALE`. It defaults to `en`.

To change the fallback, put `PUBLIC_DEFAULT_LOCALE=ko` in the root `.env` and rebuild with `bun run build` or `docker compose up -d --build --wait`. Restart the Bun server after a local build. A browser that prefers English will still open in English. Variables beginning with `PUBLIC_` can be bundled into the browser client. Never use that prefix for secrets.

## Translate the JSON files

For example, to add French, copy both English files using the same lowercase language tag.

```sh
cp locales/en.json locales/fr.json
cp assets/en.json assets/fr.json
```

- In `locales/fr.json`, set `languageName` to `Français`. Translate the values. Keep all keys and placeholders such as `{count}` and `{label}` intact.
- In `assets/fr.json`, translate each `name` and the entries in `jobs`. Preserve all 52 location IDs and their order. Keep job counts, duplicates and order unchanged so each translation refers to the same card. Retain the [upstream MIT notice](https://github.com/aooen/spyfall/blob/master/assets/LICENSE-spyfall.txt) for the data from [Adriano’s Spyfall repository](https://github.com/adrianocola/spyfall).
- Run `bun run build`. The build checks the files and generates `locales/index.ts`. Include the updated index with your translation. Do not edit it by hand.
- Restart the server, switch languages on the name screen and play through a round. Check long labels on a phone. Use a fresh browser profile to test automatic language detection.

The Docusaurus guide has its own language selector. Its translations are independent of the in-game JSON files.
