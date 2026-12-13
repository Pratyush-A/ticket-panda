# TicketPanda: design

The look is ported from the earlier TicketPanda frontend (design only; none of its app behaviour). Idea: a box office for what's on in your city. The category posters bring the colour and the interface stays light and quiet around them. A ticket you own gets the stub look (tear-off notches, printed reference, rubber stamp); event cards never borrow it.

Tokens live in `frontend/src/index.css` under `@theme`.

## Colour
| Token | Hex | Use |
|---|---|---|
| page | #f7f6f1 | ground, header, tab bar: warm paper |
| card | #fefdfb | raised surfaces |
| raised | #ece9e1 | skeletons, inset panels |
| line | #dad7cf | hairlines between rows, card rings |
| edge | #b6b2a9 | the edge of anything you press or type into |
| ink / ink-2 / muted | #191713 / #4c4842 / #635e58 | text, three levels |
| pine / pine-hover / pine-tint | #296948 / #1e5a3c / #e0f2e6 | the one primary: main button, links, selected chips, tab underline |
| tangerine / tangerine-text | #f88a3d / #9c4400 | points and offers only (unused so far) |
| sky | #0891c9 | icons only, never text |
| danger | #ad2b2d | errors, sold out, delete |

No black anywhere: ink is for text, icons and the focus ring. An action is the one pine primary (`btn-primary`) or a card with an edge (`btn-line`). Selection is a pine tint with a pine edge, or a pine underline for tabs.

## Type and shape
- Familjen Grotesk (variable) for everything. Departure Mono (`font-print`) only for what a ticket printer prints: booking references, event codes, stamps.
- Sentence case. Radius by size: inputs and buttons 12px, chips 10px, cards and panels 16px. No pills.
- One depth cue per surface: a 1px ring for cards; a soft shadow only on dialogs.

## Components
- `ui/Button` (`btn-primary`, `btn-line`, `btn-quiet`, `btn-danger`): 44px tall, press feedback on pointer-down (scale 0.97, 100ms).
- `EventCard`: poster, name, date, category and venue, price and seats left. `ui/Poster` uses the event's category picture, falls back to drawn art, and sets a type poster when a category repeats in one list.
- `AppShell`: a translucent header; the nav is a top bar with a pine underline on laptops and a bottom tab bar on phones (one `<nav>`, laid out two ways).
- `ui/Dialog`: a sheet that rises from the bottom edge on phones (340ms, iOS curve) and settles in at the centre on wider screens.
- Bookings are tickets: stub with notches, reference in Departure Mono, a rubber stamp for Confirmed or Cancelled.
- `ui/EmptyState` and `ui/Panda`: the panda shows up in empty states, not-found and the login, never on top of content.
- Sign-in: the city print runs along the bottom, the card sits on the paper above it.

## Motion
No entrance animations on pages. Reduced motion removes all movement; sheets keep a 150ms fade. Header and tab bar go solid with reduced transparency.

## Ban list (checked by `frontend/src/design-rules.ts`)
No purple, no pure black, no solid ink fills or black buttons, no black checkboxes, no pill shapes, no gradients, no Inter, Roboto, Arial or Space Grotesk, no lime bamboo, no card inside a card. Also: no labels above headings, no floating stat boxes.

## Phone first
Build at 390 px, then widen. Tap targets at least 44 px, text at least 14 px, no sideways scroll. One h1 per page; unknown addresses show a not-found page.
