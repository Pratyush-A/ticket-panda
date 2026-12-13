# TicketPanda: design

Name and look: TicketPanda. Idea: a ticket you can hold, with a booking reference and an "Admit" stamp.

## Colour (contrast measured with WCAG 2.x)
| Token | Hex | Use | Measured |
|---|---|---|---|
| paper | #FAF7F0 | page background | n/a |
| ink | #1D1B16 | body text | 16.08:1 on paper |
| muted | #5F5A4E | secondary text | 6.42:1 on paper |
| pine | #1F4D3A | primary buttons, links | 9.0:1 on paper; paper text on pine 9.0:1 |
| edge | #8A8473 | control borders | 3.49:1 on paper |
| danger | #9B2C1F | errors | 7.08:1 on paper |

## Type and shape
One font family (not Inter, Roboto, Arial or Space Grotesk). Radius scale: 6 px controls, 12 px sheets.

## Ban list
No purple, no black buttons, no pill chips, no labels above headings, no cards inside cards, no gradient overlays, no floating stat boxes.

## Phone first
Build at 390 px, then widen. Tap targets at least 44 px, text at least 14 px, no sideways scroll. One h1 per page; unknown addresses show a not-found page.
