// The default timezone of the product (docs/DESIGN.md): an account belongs to
// no workspace, so no workspace timezone applies.
const DATE = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

/** dd/mm/yyyy. */
export function formatDate(isoDateTime: string): string {
  return DATE.format(new Date(isoDateTime));
}
