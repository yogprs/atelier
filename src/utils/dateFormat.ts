import dayjs from "dayjs";
import isToday from "dayjs/plugin/isToday";
import isYesterday from "dayjs/plugin/isYesterday";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);
dayjs.extend(isToday);
dayjs.extend(isYesterday);

/** The day above the messages of that day. */
export const formatDay = (date: string) => {
  const d = dayjs(date);

  if (d.isToday()) return "Today";
  if (d.isYesterday()) return "Yesterday";

  const isThisYear = d.isSame(dayjs(), "year");
  return d.format(isThisYear ? "dddd, MMMM D" : "dddd, MMMM D, YYYY");
};

/** The same next to a name, where there is little room. */
export const formatListDate = (date: string) => {
  const d = dayjs(date);

  if (d.isToday()) return formatTime(date);
  if (d.isYesterday()) return "Yesterday";
  if (d.isAfter(dayjs().subtract(6, "day").startOf("day"))) {
    return d.format("dddd");
  }
  return d.format(d.isSame(dayjs(), "year") ? "MMM D" : "DD/MM/YY");
};

/** When something happened, where the exact time matters. */
export const formatDateTime = (date: string) => {
  return dayjs(date).format("D MMMM YYYY, hh:mm A");
};

export const formatTime = (date: string) => {
  return dayjs(date).format("hh:mm A");
};
