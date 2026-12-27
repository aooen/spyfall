# How to play

Players take turns asking questions about a shared location. A good question tests whether someone knows the place without giving its name away. Try “What would you wear here?” or “Would it be noisy at lunchtime?”

## Open a room

Choose a unique name in your room. The host creates the room, then everyone else joins from the room list. You need at least three players to start. There is no player cap. The host can close the lobby to send everyone back to the list. Closing a browser leaves the room open.

Choose a time limit between one second and 24 hours. The default is eight minutes. Assign at least one Spy or Fool and leave at least one Citizen. A warning appears when Spies and Fools together outnumber the other players. The host can still start. Reducing the Spy count to zero adds a Fool if needed.

| Role    | Private card                             | How to play                                               |
| ------- | ---------------------------------------- | --------------------------------------------------------- |
| Citizen | Real location                            | Identify anyone whose answers do not fit.                 |
| Spy     | No location                              | Blend in and work out the real location.                  |
| Fool    | A Citizen card with a different location | Answer as a Citizen. You only learn your true role later. |

**Who is the target?** With at least one Spy, the group must catch a Spy. Fools belong to the Citizens in this mode. With no Spies, the group must catch a Fool instead. Fools form their own team in this mode.

## Choose locations and jobs

New rooms include the 27 base locations. Select all to include the 25 expansion locations, or clear the selection and check only the places you want. The list is visible in the lobby. A single choice fixes the real location. All Fools receive the same alternative location.

Jobs are optional and start disabled. When enabled, the game deals jobs for the location shown on a card and reshuffles when it runs out.

## Discuss and take notes

After a three-second countdown, each player has five seconds to read their private card. Reopen it during discussion if needed. Tap a name to cycle through bold, crossed out and unmarked. Only you see your notes. Spies can also mark locations.

The host can move straight to voting or extend discussion from the **⋯** menu. The available increments are 30 seconds, one minute, three minutes and five minutes.

## Vote and make a final guess

Every player except a Spy can vote or abstain. Everyone votes in a game with no Spies. You can change your ballot until the host closes voting. Other players see the participation count only.

The host needs at least one submission, including an abstention, to close voting. If some players have yet to vote, the host must confirm. A tie at the top triggers a runoff between the tied candidates.

- If everyone abstains or the group picks someone on the Citizens’ team, the opposing team wins.
- If the group catches a Spy, or a Fool in a game without Spies, that player gets one final guess. A caught Fool cannot choose the location on their card.
- A correct guess wins for the caught player’s team. An incorrect guess wins for the Citizens.

## Return or reconnect

Results show your real role and the correct location. Fools also see the place they were shown. Guests can return to the lobby individually. When the host returns, everyone else follows and the last location is excluded. If ten or fewer choices remain, the next pool resets to all 52 locations.

Use the same browser and site address to recover your seat after sleep, a refresh or a brief outage. Clearing site data or closing a private browsing session may erase your player token. The server saves cards, ballots and absolute deadlines in SQLite. The timer continues during a server restart.

On return, the browser keeps your last screen visible while it fetches the current state. Votes and changes require a server response. During play, guests can leave if the host has been offline for at least 60 seconds. Leaving forfeits the seat for that round.
