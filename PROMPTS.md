# Development prompts

[한국어](PROMPTS.ko.md) · [Back to the README](README.md)

This is an English translation of the [Korean prompts](PROMPTS.ko.md) I used to vibe-code this project with GPT-6.3 Astra. I originally wrote them in casual Korean and lightly edited them to use polite speech.

Without separate instructions, the AI decided it needed [`client/public/agent.svg`](client/public/agent.svg) and [`client/public/mark.svg`](client/public/mark.svg) and generated them on its own from the first prompt.

After we tried it out in person, I made some more changes to balance the game and improve how it plays. So you’ll notice a few differences between what I originally asked for and how the game works today.

---

### 1. Getting started

> Could you build a web app for playing Spyfall with a group of friends in person? Please use Bun.js to run the backend and transpile the frontend, and package everything in a single Docker image so it’s easy to deploy. I’d like to use Hono for the backend and Svelte + Tailwind CSS for the frontend.
>
> You can use https://github.com/adrianocola/spyfall as a reference. Please bring over the game’s text assets, like the list of locations. I’m expecting about 13 people to play, so could you remove Spyfall’s usual player limit?
>
> We’ll all be on our phones, talking to each other in person. Even if someone’s connection gets spotty, say because their phone goes to sleep, please make sure the game keeps going and nobody sees the wrong information. That goes for the lobby too. If someone refreshes the page, it should pick up right where the game is. (As far as the game is concerned, there’s no such thing as a “disconnected” player.)
>
> Whenever someone opens the app, ask them to pick a name first. Once they’ve done that, show them the rooms people have already created. Whoever creates a room gets to name it, and the list should show the room name, how many people are in it and who’s hosting. Tapping a room takes you straight in so you can see who’s there. If a game’s already underway, leave that room off the list. Let the host set the time limit (give them plenty of flexibility here), the number of Spies (less than 50% of the players) and the number of Fools (fewer than the Spies, with the two roles together making up no more than 50% of the players). The host should also be able to kick people out, pick a location for the next round or exclude locations, turn jobs on or off and start the game. Everyone else should be able to see those settings too. Please leave out in-app chat and any log of settings changes.
>
> When the host taps Start (confirm), count down 3-2-1 for everyone before the game starts.
>
> For Citizens, show `You’re a Citizen. You’re at '[location]'.` for five seconds. (If jobs are on, also show `Your job is '[job]'.`) After that, show the full list of locations in gray, with the one we’re playing at in bold black text. Put the time left at the top in white on a black header. Let players switch between the location list and the player list using tabs. On the player list, let them make private notes by putting a check mark or an X next to someone’s name. (Please put a short explanation of how to do that below the tabs, just above the player list.)
>
> Pick the Spies at random. Show them `You’re a Spy. Figure out where you are without making anyone suspicious.` for five seconds, then let them make private notes by putting a check mark or an X next to any location on the full list. (Please put the instructions below the tabs, just above the location list.) I don’t want anyone to get suspicious because a Spy’s screen looks different from a Citizen’s. Give Spies the same player list too, and make it so that if someone glances over, marking a location looks just like marking a player.
>
> Fools see the same thing Citizens do, except they’re shown a different location.
>
> Once time’s up, let people vote anonymously from the player list and change their vote anytime until the host taps Next. Sort the list like a leaderboard, with whoever got the most votes at the top. Spies don’t get a vote. When the host taps Next (confirm), if the person with the most votes is a Spy, show everyone `[Name] was a Spy. But if [Name] guesses where we are, the Spies win.` Let that person see their notes alongside the list of locations and pick one (confirm). If they get it right, the Spies win. If they get it wrong, the Citizens win. If the person with the most votes isn’t a Spy, the Spies win. Show everyone the lists of Spies and Fools, with confetti only for the winning team. (Fools are on the Citizens’ team.)
>
> When the game ends, take everyone back to the lobby with the location we just played at excluded by default. Let the host add it back in. Give the host buttons they can use at any time to end the game and go back to the lobby (confirm) or stop the timer and move on to the next phase (confirm). Anyone can leave the lobby whenever they like. During a game, only show the Leave button on the left side of the black header if it’s been at least a minute since the server last got a heartbeat from the host. Wherever I’ve put (confirm), please ask people to double-check their choice in case they tapped something by mistake.

---

### 2. First round of feedback

> The icon on the `You’re a Spy` screen is so big that someone sitting next to me could easily spot it. Could you remove it?
> On the voting screen, could you use little people icons to show how many people have voted instead of showing a number?
> I’m going to host this on a separate domain, so please take out the QR code feature.
> Could you tidy up `README.md` too?

---

### 3. Adding MCP

> I’d like to try this out myself, and it’d be great if I could get several players to actually join in for the test.
> Having AI agents play through browser automation burns through a lot of tokens, so could you add an MCP server?
> Don’t worry about chat for now. Let’s get MCP working first.
> Please put an AI icon or badge next to each agent in the player list so we can tell them apart from the human players.
> Could you set it up so each agent picks its own name and then keeps playing with the `token` it gets back?

---

### 4. Following up on MCP

> It looks like there isn’t an MCP tool for creating a room. Is there anything else a human player can do that’s still missing from MCP?
> Could you also add a tool to look up how to play, like the help button in the top-right corner of the web app?
> You can skip the tool for taking private notes. The AI can keep track of its deductions in its own context.
