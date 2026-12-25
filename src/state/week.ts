const DAYS = 7;
/** The stretch of the page, between the wheel and the bucket, in which a pot dries. */
const FROM = 1.24;
const TO = 1.61;

/** How many days the pot has stood there, 0…7. */
export const daysAt = (at: number): number =>
  Math.min(1, Math.max(0, (at - FROM) / (TO - FROM))) * DAYS;
/** The day of the week it is, 1…7. */
export const dayAt = (at: number): number => dayOf(daysAt(at));
export const dayOf = (days: number): number => Math.min(DAYS, Math.floor(days + 0.02) + 1);
