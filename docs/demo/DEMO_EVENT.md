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

A group price is the **total for that many tickets**. The form shows what it comes to per ticket and what it saves.

| Section name | Seats | Price per ticket (₹) | Group prices (press **Add group price**: tickets, total ₹) |
| --- | --- | --- | --- |
| Corner A | 40 | 1500 | 3 tickets: 3300, 6 tickets: 6000 |
| Corner B | 60 | 1000 | 3 tickets: 2400 |
| Premium Lounge | 20 | 5000 | none (single tickets only) |
| General Stand | 200 | 300 | 2 tickets: 570, 3 tickets: 850, 4 tickets: 1140 |

These cover every case: two sections whose group price differs for the same group size (A and B), a section with
several group steps (A, General), a section with none (Premium Lounge), and different group sizes per section.
A group price cannot cost more than buying the same tickets one by one, or more than making them up from smaller
groups: 4 tickets for 1,150 would be refused, because two groups of 2 cost 1,140.

## What the customer sees and pays

Sign in as a customer with a phone number and the code, then open the event. A booking is charged the cheapest mix
of group prices and single tickets.

The largest group size is the most tickets one booking can hold. Corner A allows 6, Corner B 3 and General Stand 4;
the ticket counter stops there and says to make a second booking for more. Premium Lounge has no group price, so it
is limited only by its seats.

| Section | Tickets | Total | How it is made up |
| --- | --- | --- | --- |
| Corner A | 1 | 1,500 | single |
| Corner A | 2 | 3,000 | two singles (no 2-ticket price) |
| Corner A | 3 | 3,300 | the 3-ticket price, saves 1,200 |
| Corner A | 4 | 4,800 | 3-ticket price + 1 single |
| Corner A | 6 | 6,000 | the 6-ticket price |
| Corner B | 3 | 2,400 | same 3 tickets, a different corner, a different price |
| Premium Lounge | 4 | 20,000 | no group price |
| General Stand | 2 | 570 | |
| General Stand | 3 | 850 | |
| General Stand | 4 | 1,140 | |

The event card shows **From ₹283.33**, the lowest per-ticket price anywhere in the event (850 for 3).

## Things to try

- As the admin, open **Bookings** in the menu to see every customer's bookings for your events: who booked, which
  section, how many tickets, the total and the status, with totals that you can narrow to one event.

- Filter the home screen by State = Maharashtra, City = Mumbai, or type `arena` in Venue.
- As a customer, book 3 tickets in Corner B, open **My bookings**, and see the section and city on the ticket.
- Cancel the booking and see the seats return to Corner B only.
- In Admin: **Edit** changes the venue, picture and prices (not seats or the code); **Add seats** asks which section.
- Try a mistake: a group price above the single price, or a pincode of `12`. The error appears beside the box.
