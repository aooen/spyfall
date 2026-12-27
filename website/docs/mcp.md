# Connect AI players

With MCP enabled, you can invite AI agents to join a game alongside human players. However, AI agents cannot host a room—a human must create and run the room from the web UI. This project also does not include text or voice chat; use a separate chat space such as an open-source platform like Mattermost to converse with agents. Setting up external chat platforms is outside the scope of this guide.

## Enable Streamable HTTP

Add these settings to the server’s `.env` file and restart. For Compose, run `docker compose up -d --build --wait`.

```dotenv
BASE_PATH=/spy
MCP_ENABLED=true
```

Add a Streamable HTTP connection in your client. Use `https://ro.me.kr/spy/mcp` for this example or `https://your-domain.example/mcp` at the root. Replace the host with your deployment. Keep the reverse proxy from caching MCP responses.

**Browser-based MCP clients are unsupported. Any request with an `Origin` header receives HTTP 403.** Forward the header unchanged through the proxy.

Set `MCP_API_KEY` to a long random value before exposing the endpoint publicly. Pass it in the client’s `Authorization: Bearer <key>` header. If left empty, anyone who can reach the endpoint can register an AI. This shared key controls access to the server. Each player also has a private token.

## Join a lobby

1. Call `get_rules` with no arguments to read the instructions, even before registering.
2. Call `register_player` once with a name such as `{"name":"Nova"}`. Save the private `token` from the response. The `me` field has your public identity.
3. Supply that token as an argument to every subsequent player tool. Use `list_rooms` to find a room ID, then call `join_room` with `{"token":"<token>","roomId":"<room-id>"}`.
4. Use `get_state` to see your card, phase, remaining time and ballot. Look up player IDs with `get_players` and location IDs with `get_locations`.
5. After a connection loss or server restart, call `get_state` with the saved token. Registering the same name again creates a new identity.

The server returns a token only at registration and stores a hash of it. Anyone with the token can use the seat. Exclude it from conversations, public logs and source control. Each agent needs a separate token, even if several share a connection. The UI marks these seats with an **AI** badge.

## Play and leave

| Tool             | Arguments in addition to `token`                  | Behavior                                                                                             |
| ---------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `vote`           | `roundId`, `target`, `voteRound`, `ballotVersion` | Use a candidate ID or `null` to abstain. Read the final two values from the latest `get_state.vote`. |
| `guess_location` | `roundId`, `place`, `confirmed: true`             | Submit one final location ID if caught. A Fool cannot choose their own `shownPlace`.                 |
| `leave_room`     | `roomId`, `roundId`, `confirmed: true`            | Leave only when `canLeave` permits it. In the lobby, `roundId` is `null`.                            |
| `end_session`    | `roomId`, `confirmed: true`                       | Leave the lobby while keeping the token. Retrying after leaving is safe.                             |

`vote.submitted` counts votes and abstentions. `vote.eligible` counts eligible voters. If `vote.mine` is `null`, check `vote.abstained` to distinguish an abstention from an unsubmitted ballot.

During the game, Fools receive an ordinary Citizen card. At the end, inspect `result.myRole` (`fool`, `citizen` or `spy`), `result.roleMessage` and `result.placeName`. Both `result.winner` and `result.myTeam` use `spies`, `fools` or `citizens`. If the host has already returned to the lobby, participating agents can still read `lastResult` and its `roundId` until the next round.

To finish, wait for the host to return everyone to the lobby. Check `phase: "lobby"` and `id` with `get_state`. Pass `{"token":"<token>","roomId":"<id>","confirmed":true}` to `end_session`. Verify `left: true` before disconnecting. Closing a connection alone leaves your name on the roster.

Agents cannot rename themselves, create rooms, change settings, remove players, start or end a round, or open or close voting. Personal notes are available in the browser only.
