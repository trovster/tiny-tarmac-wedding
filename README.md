![Tiny Tarmac: The Wedding: a red truck carrying a three-tier wedding cake past a church, with a line of cars in ribbons behind it](public/assets/img/og-image.jpg)

# Tiny Tarmac: The Wedding

> **Till kerb do us part.**

[![Play Tiny Tarmac: The Wedding](play-the-game.svg)](https://tiny-tarmac-wedding.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/tiny-tarmac/wedding/)

A three-tier cake, the bride, and a line of guests who follow you everywhere. Every corner you cut, they cut too.

One of the Odd Jobs in [Tiny Tarmac](https://games.trovster.com/tiny-tarmac/). You drive the wedding lorry, seen from above, in a big wobbly red truck with a flatbed on the back.

## How to play

A town with five churches: St Agatha's with its spire, the twin towers of the Cathedral, the Round Church, St Cuthbert's Dome and what is left of Quilby Abbey. Each wedding names a church. Collect what it wants by stopping in the dashed ring, then stop in the ring in front of the church.

- **The cake** stands on the back in three tiers. Brake or corner hard and it leans and slides, and past a point the top tier goes over the side. Lose all three and the wedding is off.
- **The bride** rides behind the cab, with her face over her head. Jolts, hard bends and driving on the grass upset her, and gentle driving brings her round. Upset her enough and she gets out.
- **The guests** follow in their own cars, ribbons and tins and all.

**Guests drive your exact route.** They do not find their own way. Clip a kerb, a flowerbed or the green and every one of them clips it after you, and each goes on your bill. The ring under each car is green when it is keeping up, amber when it is falling behind and red when it is lost. Drive off from one, at a red light say, and it stops where it is: go back near it and it joins on again at the back. Guests are never solid to your truck, so they cannot box you in, but running into one costs a bumper.

## Shifts

| Shift | When | What's up | Par |
| --- | --- | --- | --- |
| Cake Run | A golden morning | Two cakes | 2:10 |
| The Bride | A bright noon | Two brides | 2:25 |
| Follow Me | A rainy afternoon | Guests, and more guests | 2:35 |
| Big Day | A golden evening | Cake, bride and guests | 4:15 |
| Christmas | A snowy night | All of it at once | 4:45 |

Three stars a shift: get them married, beat par, and spoil nothing, which means every tier delivered, nobody lost on the way, a bride who never got cross and nothing on the bill. Finishing a shift opens the next. Progress is kept in your browser.

## Controls

| | Keyboard | Touch |
| --- | --- | --- |
| Drive, brake and reverse | Up and down, or W and S | Drive and Brake |
| Steer | Left and right, or A and D | Arrows, or a thumbstick (set in the pause menu) |
| Handbrake | Space | Hand button |
| Map | M or Tab | Map button |
| Horn | H | Tap the road |
| Headlamps | L | |
| Back on the road | R | Reset button |
| Pause, sound | P or Escape, N | Buttons at the top |

`?shift=1` to `?shift=5` starts a shift straight away, `?unlock` opens them all, and `?touch=1` shows the touch controls on a desktop.

## How it is built

Vite, TypeScript and three.js, with every model, picture and sound made in code. It works offline once loaded.

```sh
npm install
npm run dev
npm test
npm run build
```

- `src/world/` is the town: the map (`Parish.ts`), routing, the churches, scenery, traffic and light.
- `src/game/` is the rules (`Shift.ts`), the guests (`Convoy.ts`), the cake and the bride (`Cargo.ts`), a bot that can finish every shift, and everything that joins them to the screen. `Shift` draws nothing, so the tests play whole shifts in Node.
- `src/models.ts` and `src/cargo.ts` are the truck, the cake, the bride and the guests' cars.
- `tests/play.mjs` prints how the bot gets on: `node tests/play.mjs [shift]`.

See [docs/artwork.md](docs/artwork.md) for the icons, logo and social card.
