# Demo event for reviewers

Sign in as the admin at `/login/staff`, choose **Admin**, then **Add event**, and enter the values below.
The picture is `demo-event-thumbnail.png` in this folder (drawn for this project, 40 KB).
Everything here is made up, including the address.

## Event

| Box | Value |
| --- | --- |
| Name | Panda Cup Final |
| Category | Sports |
| Starts at | 23 Jan 2027, 6:30 pm (change it if that date has passed) |
| Thumbnail | `demo-event-thumbnail.png` |

The event code is not typed. The server makes it (for example `TP-00001-K7M`) and it is never reused.

## Venue

| Box | Value |
| --- | --- |
| Venue name | Panda Arena |
| Address line 1 | Plot 12, Sports Complex Road |
| Address line 2 | Near Andheri Metro Station |
| Address line 3 | Entry through Gate 4 |
| City | Mumbai |
| State | Maharashtra |
| Pincode | 400053 |

## Sections (press **Add section** three times)

| Section name | Seats | Price per ticket | Group prices (press **Add group price**) |
| --- | --- | --- | --- |
| Corner A | 40 | 1500 | 3 or more: 1200, 6 or more: 1000 |
| Corner B | 60 | 1000 | 3 or more: 800 |
| Premium Lounge | 20 | 5000 | none (single tickets only) |
| General Stand | 200 | 500 | 4 or more: 400, 10 or more: 300 |

These cover every case: two sections whose group prices differ for the same group size (A and B), a section with
two group steps (A, General), a section with none (Premium Lounge), and different group sizes per section.

## What the customer sees and pays

Sign in as a customer with a phone number and the code, then open the event.

| Section | Tickets | Price each | Total | Note |
| --- | --- | --- | --- | --- |
| Corner A | 1 | 1,500 | 1,500 | single price |
| Corner A | 2 | 1,500 | 3,000 | still below the group size |
| Corner A | 3 | 1,200 | 3,600 | "Group price applied", saves 900 |
| Corner A | 6 | 1,000 | 6,000 | second group step |
| Corner B | 3 | 800 | 2,400 | same 3 tickets, a different corner, a different price |
| Premium Lounge | 4 | 5,000 | 20,000 | no group price |
| General Stand | 4 | 400 | 1,600 | |
| General Stand | 10 | 300 | 3,000 | |

The event card shows **From ₹300**, the lowest price anywhere in the event.

## Things to try

- Filter the home screen by State = Maharashtra, City = Mumbai, or type `arena` in Venue.
- Book 3 tickets in Corner B, open **My bookings**, and see the section and city on the ticket.
- Cancel the booking and see the seats return to Corner B only.
- In Admin: **Edit** changes the venue, picture and prices (not seats or the code); **Add seats** asks which section.
- Try a mistake: a group price above the single price, or a pincode of `12`. The error appears beside the box.
