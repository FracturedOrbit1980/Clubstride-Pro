# Player card stats

The card shows six headline stats derived from the 17 Clubstride ratings. Each rating is on the 1 to 5 coaching scale. The card scales a rating onto 1 to 99 with:

`round(((rating - 1) / 4) * 98 + 1)`

| Card stat | Source ratings |
|---|---|
| PAC | Pace / sprint speed |
| SHO | Shooting / finishing |
| PAS | Passing accuracy, first touch |
| DRI | Dribbling / ball control, weak foot, agility |
| DEF | Positioning, scanning, spatial awareness |
| PHY | Stamina, strength, work rate |

The overall number is the mean of the six card stats that have at least one source rating. A missing rating is left off the card rather than treated as zero.

Season figures come from completed match data: appearances are matches with minutes above zero, minutes are the recorded playing time, and goals and assists are the match events for that player.

Mental ratings stay on the full profile. They are not folded into the six card stats.

The featured card is an original Clubstride shield, about 0.7 as wide as it is tall, with a flat top, stepped shoulders, straight sides, and a curved point. Everything on the face is clipped to that shield. Overall below 65 is bronze, 65 to 74 is silver, 75 to 84 is gold, and 85 or above is the Clubstride special edition. An unrated card uses bronze. Cards rated 75 or above use the shinier rare finish. Gold and silver use dark text. The special edition uses light text on navy, cyan and volt. The rating, position, pennant and club badge stack on the left. The photo fills the upper part of the shield and fades into the card. With no approved photo, the same area shows a silhouette. The name sits in capitals above a divider, then the six stats in two columns. Season figures sit under the card. Player records do not store a nationality, so the flag slot shows the Clubstride pennant. On a phone the card tilts with device motion when that sensor is available. On web and desktop, moving the pointer or dragging across the card tilts it. Reduce-motion keeps the card still. Device motion stays on the device and is not stored. Share on web still downloads a card image. `npm install` copies CanvasKit into `public/` for the web build.
