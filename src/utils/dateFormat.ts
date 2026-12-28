import dayjs from "dayjs";
import isToday from "dayjs/plugin/isToday";
import isYesterday from "dayjs/plugin/isYesterday";
import relativeTime from "dayjs/plugin/relativeTime";

dayjs.extend(relativeTime);
dayjs.extend(isToday);
dayjs.extend(isYesterday);

export const formatDate = (date: string, isTodayTime: boolean) => {
  const d = dayjs(date);

  if (d.isToday()) return isTodayTime ? formatTime(date) : "Today";
  if (d.isYesterday()) return "Yesterday";

  const isThisYear = d.isSame(dayjs(), "year");
  return d.format(isThisYear ? "dddd, MMMM D" : "dddd, MMMM D, YYYY");
};

export const formatTime = (date: string) => {
  return dayjs(date).format("hh:mm A");
};
