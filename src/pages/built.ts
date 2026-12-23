import { firings } from '../state/calendar';

/** The calendar at the moment of the build, so the dates and the countdown are in the HTML itself. */
export const calendar = firings(Date.now());
