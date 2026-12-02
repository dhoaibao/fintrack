# ADR-045: Redesign pickers, filter, and a third run of part 2

- Status: Accepted; [ADR-046](ADR-046-redesign-remaining-components.md) records the third run of part 2.
- Date: 2026-12-02
- Supersedes: the split of part 2 into two runs of [ADR-044](ADR-044-redesign-shared-components.md#part-2-is-built-in-two-runs).

## Context

[ADR-044](ADR-044-redesign-shared-components.md) built the first run of part 2 of the [redesign](../specs/ui-redesign.md), left the pickers and the restyled components to a second one, and said that run would look at date libraries again. On 2026-12-02 the user split the second run, chose to handle dates in the product's own code, and chose how a phone sheet meets the 44px touch rule where the design draws smaller shapes.

## Decision

### Part 2 is built in three runs

1. The floating layers (ADR-044).
2. `DatePicker`, `DateRangePicker`, `MonthPicker`, `TimePicker`, `FilterPopover` with `AppliedFilters`, a new `Checkbox`, and the new look of `Chip`.
3. The new look of the rest of `Chip` (its count), `Tabs`, `Card`, `Dialog`, `Toast`, `EmptyState`, `MoneyInput`, `AmountText`, and `Switch`, and the segmented control.

The text area, the stepper, and the ratio slider that the date board also draws wait for the third run or for the screen that uses them.

### Dates stay in the product's own code

A picker takes and gives plain strings, `YYYY-MM-DD`, `YYYY-MM`, and `HH:mm`, as the forms of the product already do. The arithmetic runs on UTC dates in `packages/ui/src/lib/calendar.ts`. No picker reads the clock of the device: the caller gives today and now in the time zone of the workspace ([ADR-002](ADR-002-money-and-tenancy.md)). No dependency is added.

Rejected: `react-day-picker` with `date-fns`, two dependencies that help with the day grid alone and whose markup and focus would be bent to the design; and restyled native inputs, which cannot draw the marks, the ranges, or the columns.

### Touch areas on a phone

Below 768px a shape keeps its drawn size and takes a touch area of at least 44px: days, months, hours and minutes, chips, the arrows of a calendar and of the month stepper, the rows and links of a filter, and the buttons of an applied filter. Rows of chips stand further apart so that the areas do not overlap. The close button of a bottom sheet stays 36px, as ADR-044 drew it.

### What the design does not draw

- A calendar shows the weeks its month has, four to six.
- The arrows of a calendar are named by the month they lead to, because "Tháng trước" is also a range preset; the arrows of a year, by the year. The month stepper keeps "Tháng trước" and "Tháng sau".
- A marked day names its marks in its accessible name, and a legend in the layer explains the dots. A day with both marks shows the dot of a debt. On a picked day the dot takes `on-primary`.
- In a range, the first press starts it and the second ends it, in either order; one day applied is a range of that day. "Xóa" gives no range and closes. "Tháng này" runs from the first day to today, as the board shows it, and "7 ngày" and "30 ngày" end today.
- A sheet for one day opens on the value, or on today. Its chip "Chọn ngày" is pressed while another day is held and moves the focus to the grid.
- The sheets of a range, a month, and a time follow the sheet of a day, with the actions of their popover at the bottom.
- A typed time is read on Enter or on leaving the field; text that is no time brings the last one back. The columns hold every hour and every fifth minute, five rows in view. A typed minute between two of them is kept. "Bây giờ" takes the time and closes; "Xong" or Enter confirms; any other close keeps the old time.
- The filter's sheet is titled "Lọc". "Xóa lọc" leaves it open, and the apply button closes it. The caller holds the values. An amount that cannot be read says so with the words of the money field, once the field is left.
- The button that removes an applied filter is named "Xóa lọc" with the filter's words.
- Actions in a popover are 32px high, 30px under the time columns, and stay in view when a short window makes the layer scroll. In a sheet they are 44px.

## Consequences

- No product screen uses these pieces yet; each takes them in its own part, and its tests then need a `matchMedia` stub.
- A picker trusts its caller for a real date; it checks only what a person types into the time field.
- The day pickers have no first or last day. A screen that needs one adds it.
- The redesign has one run more.
