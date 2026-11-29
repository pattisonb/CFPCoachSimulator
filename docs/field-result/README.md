# A Field Game's Result, Sent Back to the Sim

Play It on the Field gets a roster link from the sim (`GET /api/season/{id}/playlink/{team}` for each team and
`GET /api/season/{id}/playlink_game` for the game itself). This folder is the other direction: the shape of one played
game's result, so the field can send it back and the season counts it as played, with the scores, the team totals and
every player's stat line from the field.

The shape is the sim's own box score, as the season keeps every game it plays, keyed by the same ids the link sends.
`example.json` is a real game from the sim in this shape (week 2, Ohio State 58, Ball State 14), and `keys.json`
lists every stat name the sim records, read from 260 simmed games.

The sim does not read these yet: the import (an API route that takes this file and records the game) is the next
step on the sim's side, once the field sends this shape.

## The file

```jsonc
{
  "format": 1,                    // this shape's version
  "source": "field",              // who played it
  "event_id": "401858432",        // the game: playlink_game's game.event_id (the season's own id for it)
  "season_year": 2026,
  "week": 2,
  "home": { ...side },            // the home side, as below
  "away": { ...side },
  "winner": "home",               // "home" or "away" (no ties: college overtime ends every game)
  "overtime_periods": 0,
  "scoring_plays": [ ... ]        // optional: every score, in order
}
```

Each side:

| Field | What it holds |
|---|---|
| `team` | The team's slug, as the link's `slug` |
| `score` | Final points |
| `quarters` | Points in each quarter, `[q1, q2, q3, q4]`; with `overtime` they add up to `score` |
| `overtime` | Points in each overtime period, `[]` when there was none |
| `team_stats` | The team's totals, by the names the sim uses (`"Pass Yards": 341`); see `keys.json` |
| `team_events` | Penalties, third downs, red zone trips and the like (`"penalties": 5`); see `keys.json` |
| `players` | One entry for every player with a stat: `{slug, name, position, stats}` |
| `injuries` | Players hurt in the game: `{slug, name, position, weeks, type}` |

A player is found by his `slug` (the link's `slug` for him); `name` and `position` are there to read the file by.
`stats` holds only the stats he has (a stat left out is 0), each by its name in `keys.json` (`"receiving_yards": 182`).
A player who played but has no stat may be left out, or sent with `{"snaps": 31}`.

A scoring play: `{quarter, clock, team ("home"/"away"), kind, points, description, home_score, away_score, try?}`.
`kind` is one of `keys.json`'s `scoring_kinds`.

## Rules the sim will hold a result to

- The game is one the season has and has not played yet (`event_id`), between the two teams it says (`team`).
- The scores agree: each side's quarters and overtime periods add up to its score, and `winner` is the side with more points.
- Every player is on the team the side names, by his `slug`.
- Stat names are the sim's own (`keys.json`); a stat name it does not know is refused, never guessed.
- Team totals agree with the players' lines (a side's pass yards are its passers' yards, and so on), within what a
  field game counts differently (sacks, for one, can count against passing or rushing).
- Numbers are whole numbers; `long_*` stats are the longest single play.
