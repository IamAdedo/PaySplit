/** First day of the UTC month containing `now` - the cycle's unique period. */
export function cyclePeriod(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}
