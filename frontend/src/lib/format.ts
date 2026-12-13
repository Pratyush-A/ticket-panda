/** Prices are stored as whole paise; show rupees with Indian digit grouping and no needless ".00". */
export function formatPaise(paise: number): string {
  if (paise === 0) return 'Free';
  const rupees = paise / 100;
  const hasPaise = paise % 100 !== 0;
  return `₹${rupees.toLocaleString('en-IN', { minimumFractionDigits: hasPaise ? 2 : 0, maximumFractionDigits: 2 })}`;
}

const CATEGORY_LABELS: Record<string, string> = {
  concert: 'Concert',
  conference: 'Conference',
  sports: 'Sports',
  theatre: 'Theatre',
  movie: 'Movie',
};

/** Screens never show the raw category code. */
export const categoryLabel = (category: string): string => CATEGORY_LABELS[category] ?? category;

export const CATEGORIES = Object.keys(CATEGORY_LABELS);

export function seatsLabel(seats: number): string {
  if (seats <= 0) return 'Sold out';
  if (seats <= 10) return `Only ${seats} seat${seats === 1 ? '' : 's'} left`;
  return `${seats} seats`;
}

/** Shows the start in the viewer's own time zone and names the zone, so nobody has to guess. */
export function formatStart(iso: string, locale?: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
    timeZoneName: 'short',
  }).format(new Date(iso));
}

/** The booking reference a person can quote at the door, built from the booking id. */
export const formatReference = (bookingId: number): string => `TP-${String(bookingId).padStart(6, '0')}`;

export const STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh',
  'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha',
  'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh',
  'Lakshadweep', 'Puducherry',
];
