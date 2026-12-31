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

The featured card is a printed-style rounded card. Overall below 65 is bronze, 65 to 74 is silver, 75 to 84 is gold, and 85 or above is the Clubstride special edition. An unrated card uses bronze. The face is brushed foil with a holographic shift and a specular highlight that follows the tilt. The rating, position and name are embossed, and the stat labels are debossed. Player records do not store a nationality, so the flag slot shows the Clubstride pennant beside the club badge. A photo sits in a masked portrait with a vignette and rim light. With no approved photo, the card shows a silhouette. On a phone the card tilts with device motion when that sensor is available. On web and desktop, moving the pointer or dragging across the card tilts it. Reduce-motion keeps the card still. Device motion stays on the device and is not stored. Share on web still downloads a card image. `npm install` copies CanvasKit into `public/` for the web build.
