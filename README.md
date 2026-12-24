# Chess

A synced multiplayer 3D chess board. Moves are checked with [chess.js](https://github.com/jhlywa/chess.js). Made for **SideQuest / AltspaceVR** worlds, and it also works in **Banter**.

There is no server: players stay in sync through the space's shared state, and the game is plain static files served from <https://chess.firer.at>.

To try it, open <https://chess.firer.at> in Altspace or Banter.

## Features

- Full chess rules, with legal move checking
- A floating panel showing whose turn it is, with seats, Reset, Mute and an (i) button: who made it, a link to the setup guide, and a Donate button that opens the donate panel in front of the game
- A bar under the panel moves it: click the bar, take the panel where you want it, and click again to put it down. On desktop the scroll wheel brings it closer or sends it further. Each player moves only their own copy, until they reload the world
- Seat locking: claim White or Black so only you can move that side. While a game is under way, only its seated players can reset it (or anyone, once a seat is left idle or empty)
- VS AI button: puts a computer player (Easy, Medium or Hard) in a free seat. Press it again for the next level, and once more after Hard to take the AI out. In a game under way only its seated players can change it (or anyone, when no person is seated)
- Switches itself off when you are far away, so it costs nothing elsewhere in the world
- Several independent boards in one world
- Lit or unlit materials

## Add it to an Altspace world (snippet)

In a Creator SDK world, add an empty GameObject at the origin, click **Add Component > BS > Snippet** and type `chess`. Or paste this into `Assets/WebRoot/index.html`, between the snippet section comments:

```html
<!-- snippet section -->
<bs-snippet name="chess" title="Chess"
  description="Synced multiplayer chess board with seat locking."
  script="https://chess.firer.at/snippet.js"
  room=""
  position="0 1 2"
  rotation="0 0 0"
  scale="0.5"
  lit="true"
  add-lights="false"
  turn-cooldown="5"
  lock-timeout="90"
  cull-distance="20"
  sound-volume="0.4"
  sound-near="2.5"
  sound-far="10"
  hide-ui="false"
  hide-board="false"
  pieces-opacity="1"
  scoreboard-position="0 0 0"
  scoreboard-rotation="0 0 0"
  scoreboard-scale="1">
  <bs-gizmo type="position" attribute="position"/>
  <bs-gizmo type="box" attribute="position" size="2 0.05 2"/>
</bs-snippet>
<!-- end snippet section -->
```

- Each placement is its own game. Its sync id is `room`, or the placement's own id when `room` is empty. Give placements the same `room` to share one game.
- `position` and `rotation` are Unity world values, and `scale` can be a single number. The other settings are listed under [Settings](#settings). An empty setting uses the default.
- The Scene-view gizmo shows the board at its default size; it does not follow `scale`.
- Unity reads the snippet section as XML: quote every attribute, close every element, and write `&` as `&amp;`.

## Add it with a script tag

This works in an Altspace world's `Assets/WebRoot/index.html` (outside the snippet section) and in a Banter space's HTML:

```html
<script src="https://chess.firer.at/Chess.js" position="0 1.1 -2" scale="0.8"></script>
```

For more than one board in a space, give each one its own `instance`:

```html
<script src="https://chess.firer.at/Chess.js" instance="board1" position="-2 1.1 -2"></script>
<script src="https://chess.firer.at/Chess.js" instance="board2" position="2 1.1 -2"></script>
```

Settings can also go in the URL, as in older setups: `https://chess.firer.at/Chess.js?boardPosition=0+1.1+-2&boardScale=0.8`.

## Settings

| Setting | Also accepted | Default | Description |
| :--- | :--- | :--- | :--- |
| `instance` |  | page URL | Sync id. Boards with the same id share one game. In a snippet, use `room` instead. |
| `boardPosition` | `position`, `board-position` | `0 1.1 -2` | Board position (x y z). |
| `boardRotation` | `rotation`, `board-rotation` | `0 0 0` | Board rotation in degrees (x y z). |
| `boardScale` | `scale`, `board-scale` | `1` | Board scale: one number, or x y z. |
| `hideUI` | `hide-ui` | `false` | `true` hides the UI panel (turn, seats, Reset, Mute). |
| `scoreboardPosition` | `scoreboard-position`, `ui-position`, `panel-position` | `0 1 0` | Position of the UI panel, relative to the board centre. `0 0 0` uses the default. The panel turns to face each player. Each player can move their own copy with the bar under it. |
| `scoreboardRotation` | `scoreboard-rotation`, `ui-rotation`, `panel-rotation` | `0 0 0` | UI panel rotation. |
| `scoreboardScale` | `scoreboard-scale`, `ui-scale`, `panel-scale` | `1` | UI panel size: `1` is normal, `2` twice as big. It also grows with the board's `scale`. |
| `lockTimeout` | `lock-timeout`, `seat-timeout`, `idle-timeout` | `90` | Seconds a seated player can leave their turn untouched before anyone can take their seat. A seat also frees up when its player leaves the space. `0` turns the timeout off. Unclaimed sides can be moved by anyone. The timer starts again with every new saved state, including one that only changes a seat. Each game gets the time from the internet when it loads (from firer.at, timeapi.io, utctime.app or timezone.io): then everyone times it from when that state was saved, by that saved internet time. While a device has no internet time, or when the state was saved by a device without it, that player times it from when their own game saw that state: someone who arrives mid-turn waits the full timeout from their arrival. If the device gets internet time later, a state saved with internet time is timed by that saved time again, so the seat can free up before a full timeout has passed since they arrived. |
| `cullDistance` | `cull-distance`, `render-distance` | `20` | Metres from the board beyond which the game switches itself off for you (board, pieces and panel), and back on when you come within a metre less. Moves made meanwhile show up when you return. `0` keeps it always on. |
| `turnCooldown` | `turn-cooldown` | `5` | Seconds after a move before the same person can move for the other side, so a double click or an eager player can't take the opponent's turn. Playing both sides alone still works after the wait. `0` turns it off. |
| `volume` | `sound-volume` | `0.4` | Volume of the sound effects (moves, captures, wins, resets), from `0` to `1`, heard at full strength near the game. `0` turns them off. |
| `soundNear` | `sound-near` | `2.5` | Distance in metres from the game within which the sounds play at full `sound-volume`. |
| `soundFar` | `sound-far` | `10` | Distance in metres at which the sounds have faded out completely, so people elsewhere in the world aren't disturbed. |
| `hideBoard` | `hide-board` | `false` | `true` hides the board, e.g. to use your own. |
| `lit` |  | `true` | Uses materials that react to scene lights. `false` uses unlit materials that ignore lighting. |
| `lighting` |  | `lit` | Older form of `lit`: `lit` or `unlit`. `lit` wins if both are set. |
| `addLights` | `add-lights` | `false` | With `lit="true"`, `true` adds a directional light, for worlds that have no lights of their own. |
| `piecesOpacity` | `pieces-opacity` | `1` | Piece opacity, 0 to 1. |

Settings can be written as `boardPosition` or `board-position`; the snippet uses the hyphenated form.

A position of `0 0 0` means automatic: the turn sign sits in its default spot next to the board. Any other value places it relative to the board.

## How to play

1. Click one of your pieces. Its square turns green.
2. Click the square to move it to.
3. A pawn that reaches the far side becomes a queen. To get a rook, bishop or knight instead, press the PROMOTE button on the panel (it goes QUEEN, ROOK, BISHOP, KNIGHT) before moving the pawn. Queen is the default. With the panel hidden (`hideUI`), pawns always become queens.

## Files

- `Chess.js`: the game.
- `models/White`, `models/Black`: the piece models.
- `snippet.js`, `snippet.html`: the Creator SDK snippet and its definition.
- `index.html`: a test page with a floor and the game.

## License

GPL-3.0. See [LICENSE](LICENSE).
