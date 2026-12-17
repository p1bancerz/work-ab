import type { Booking } from "@rezerwo/api-client";

/**
 * The room's nearest booking at `now` (ms since epoch): a confirmed booking that has not ended yet,
 * with the earliest start. A meeting in progress counts; one ending exactly at `now` does not.
 * Timestamps are compared as instants, so different ISO 8601 spellings compare correctly.
 */
export function nextBooking(bookings: readonly Booking[], roomId: string, now: number): Booking | undefined {
  let nearest: Booking | undefined;
  let nearestStart = Number.POSITIVE_INFINITY;
  for (const booking of bookings) {
    if (booking.roomId !== roomId || booking.status !== "confirmed") continue;
    if (!(Date.parse(booking.endsAt) > now)) continue;
    const start = Date.parse(booking.startsAt);
    if (start < nearestStart) {
      nearest = booking;
      nearestStart = start;
    }
  }
  return nearest;
}
