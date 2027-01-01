export function createSubmittedFormatter(locale?: string, timeZone?: string) {
  const local = new Intl.DateTimeFormat(locale, {
    calendar: "gregory", numberingSystem: "latn", timeZone,
    year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit",
  });
  const english = new Intl.DateTimeFormat("en-US", { timeZone, month: "long", hour: "numeric", hour12: true });

  // Keep the local field order and clock, but use English words and consistent punctuation.
  const pattern = local.formatToParts(0).map((part) => part.type);
  const dateOrder = pattern.filter((type) => type === "year" || type === "month" || type === "day");
  const periodFirst = pattern.indexOf("dayPeriod") < pattern.indexOf("hour");

  return (timestamp: number) => {
    const fields = Object.fromEntries(local.formatToParts(timestamp).map(({ type, value }) => [type, value]));
    const words = Object.fromEntries(english.formatToParts(timestamp).map(({ type, value }) => [type, value]));
    fields.month = words.month;
    if (dateOrder[0] === "month") fields.day += ",";
    const date = dateOrder.map((type) => fields[type]).join(" ");
    const clock = `${fields.hour}:${fields.minute}`;
    if (!fields.dayPeriod) return `${date}, ${clock}`;
    return periodFirst ? `${date}, ${words.dayPeriod} ${clock}` : `${date}, ${clock} ${words.dayPeriod}`;
  };
}
