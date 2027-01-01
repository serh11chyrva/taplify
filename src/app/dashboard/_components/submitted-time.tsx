"use client";

import { useSyncExternalStore } from "react";

const options: Intl.DateTimeFormatOptions = {
  year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit",
};
const local = new Intl.DateTimeFormat(undefined, options);
const utc = new Intl.DateTimeFormat("en-GB", { ...options, second: "2-digit", timeZone: "UTC" });
const subscribe = () => () => {};

export function SubmittedTime({ value }: { value: string }) {
  // The server does not know the visitor's time zone or clock preferences.
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const timestamp = Date.parse(value);
  return (
    <time dateTime={value} title={`${utc.format(timestamp)} UTC`}>
      {ready ? local.format(timestamp) : "…"}
    </time>
  );
}
