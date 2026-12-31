# The Last Coast

Open [the war map](http://127.0.0.1:47935/vigil/war) with `npm start`. The design server also serves it on port 47936. Choose a front to see its threat and current share of friendly control. The tactical chart shows the five targets, available supplies and lift.

| Front | Terrain | Support for the next sortie |
| --- | --- | --- |
| [Salt Reach](http://127.0.0.1:47935/vigil?front=shoals) | Cut across the shallows to cool an overheated gun. | Second Wind gives you a second dash. |
| [Crownwood](http://127.0.0.1:47935/vigil?front=pines) | Sprint across the ice for a burst of speed. Allow room to stop. | Long Nails lets shots pass through bodies and shields. |
| [Ember Vale](http://127.0.0.1:47935/vigil?front=caldera) | Keep moving in the slag. Lure pursuers into it. | Pyre makes executions explode. |

## In the field

Start with one power. The first patrol is on the road ahead. Walk into any site to start its encounter. If the fight turns against you, retreat beyond 34 metres and regroup. Survivors can follow you. Each site you take earns a choice of boons and changes the rest of the battle.

* At the **relay**, dash across the two seals to ignite them immediately, or stand on them briefly. The fleet sends two extra strikes.
* To rescue the **convoy**, break both shields and reach the survivors. Field medics restore armour at every subsequent site. Rescue also grants a redraw.
* End the **hunt** by killing the pack mother to disperse pursuing packs.
* Silence the **choir** by killing the singers who cast curses. Until then you can lure a crowd onto a curse mark.
* At the **forge**, execute the keeper to cut off armoured reinforcements.

After three sites the lift opens. Stay in its ring for nine seconds to extract. Leaving the ring pauses the countdown. A full sweep earns extra control and shields the other fronts from the immediate counterattack. Supplies refill armour, charge the furnace and give a fleet strike. During the second order, bring them home.

| PlayStation | Keyboard and mouse | Action |
| --- | --- | --- |
| × | Space | Dash |
| □ | E | Strike, hold for a cleave, strike a glowing target to execute |
| × + □ | Space + E | Dash cut |
| △ | Z | Throw the Sunblade, then move to redirect its return |
| ○ | G | Bind a group in place and detonate it |
| L1 / R1 | R / Q | Parry / release the furnace |
| L2 / R2 | Right / left mouse button | Aim / fire |
| L3 | Shift | Toggle sprint on the pad, hold to sprint on keyboard |
| D-pad up | B | Call a fleet strike along your sight line |
| D-pad left / right | Shift + T / T | Cycle destinations between encounters |
| Options | M | Field chart, routes and current boons |

The [minster assignment](http://127.0.0.1:47935/vigil?minster=shoals) takes the same support into a seven-room Pilgrimage. Defeat the Prior to win control. Dangerous rooms contribute up to three caches during the supply order. You need a field sortie to finish the final order. Standalone [Pilgrimage](http://127.0.0.1:47935/vigil), [trials](http://127.0.0.1:47935/vigil/trials) and [Siege](http://127.0.0.1:47935/vigil?mode=siege) stay available outside the war.

## Connecting a campaign

`war.js` contains pure planning and settlement functions. Use them from the browser or a host process. The renderer and Blood runtime stay out of the campaign. A run consumes one versioned plan and returns one JSON report. The plan carries a front, seed, turn, mission type, support, threat and current order. The report records the outcome, objectives, caches or room path, risk count, suit, boons, time and kills. Leaving from pause abandons the mission without submitting a report.

```js
import { initialWar, planOperation, operationReport, settleWar, describeWar } from './war.js'

const campaign = initialWar()
const deployment = planOperation(campaign, 'pines', 931, 'field')
// Pass deployment to the game as part of the night options.
// Once play.state.over is 'won' or 'lost', the game can settle the result.
function complete(play) {
  const report = operationReport(play.state)
  if (report.key !== deployment.key) return
  const next = settleWar(campaign, report)
  if (next !== campaign) return describeWar(next)
}
```

The default adapter uses the browser's local storage key `bloom.vigil.coast.v1`. A successful settlement dispatches `vigil:report` with the submitted report and then `vigil:war` with the updated board view. Use `event.detail` to read either payload. Replaying a turn against an advanced campaign returns the unchanged state.

To attach a different host to the playable screens, install `window.vigilCampaign` before loading the board and game modules on **both** pages. The following example keeps the snapshot in the current tab. A parent game can supply its own snapshot and persist the accepted report through its normal save system.

```js
import { initialWar } from '/design/war.js'

const key = 'my-game.campaign'
window.vigilCampaign = {
  read() {
    return JSON.parse(sessionStorage.getItem(key)) ?? initialWar()
  },
  seedFor({ turn }) {
    return 1 + (turn * 7919) % 2147483645
  },
  commit({ expectedTurn, report, next }) {
    if (this.read().turn !== expectedTurn) return false
    sessionStorage.setItem(key, JSON.stringify(next))
    return true
  }
}
```

The adapter is synchronous. Preload a valid snapshot before mounting a screen. The seed provider is optional. Return `true` only after accepting the turn and making the next snapshot readable. On a conflict return `false`. Dispatch a `vigil:war` event on the board page to refresh an externally updated snapshot.

For a shared campaign, keep the authoritative record in the parent service. Check the issued deployment, player and contribution before applying a report. Compare the expected turn and save the next snapshot atomically. Local settlement checks shape and progression. It cannot verify remote gameplay or coordinate concurrent clients. A shared service can aggregate many personal campaigns by consuming accepted reports instead of sharing a single turn slot among all players.

## Build and verify

The prebuilt survey module uses the pinned Bloodshot distance primitives to bake directional ground shading for each front. It samples the same rotated walls and stones as Blood collision. To rebuild, use the repository Blood toolchain, run `npm run build:studio` to fetch Bloodshot if needed, then `npm run build:survey`. `npm run build` copies the runtime and assets to the production site.

* `npm run test:design` exercises the map geometry, bindings, effects, progression and receipts.
* `node tools/expedition.mjs 1` runs every front, suit and opening family with real fixed-step simulation.
* `node tools/coast-campaign.mjs 6 15` carries six different player habits through fifteen deployment attempts each.
* Set `VIGIL_URL` to the game URL including `/vigil` for the browser checks. `node tools/coast.cjs` checks controller navigation and both mission types with scripted checkpoints. `node tools/coast-pad.cjs 3` plays each front in real time using simulated controller input. Set `OUT` to a temporary directory for captures. Both tools need Playwright with Chromium. They use isolated browser profiles.
