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

The featured card is drawn with a raised shield, embossed rating, name and stat values, and a foil highlight. On a phone it tilts with device motion when that sensor is available. On web and desktop, moving the pointer or dragging across the card tilts it. Reduce-motion turns the tilt and the opening shine off. Device motion stays on the device and is not stored. Share on web still downloads a card image.
