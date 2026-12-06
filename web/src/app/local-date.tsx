"use client";

/** A date in the Learner's own time zone, e.g. "5 December 2026". */
export function LocalDate({ date }: { date: Date }) {
  return (
    <time dateTime={date.toISOString()} suppressHydrationWarning>
      {date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
    </time>
  );
}
