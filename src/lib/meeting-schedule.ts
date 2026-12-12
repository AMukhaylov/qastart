export type SlotPreviewInput = {
  startDate: string;
  endDate?: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  breakMinutes: number;
  repeatDays: number[];
};

export type SlotPreview = { startsAt: string; endsAt: string };

function fromMoscowLocal(value: string) {
  const date = new Date(`${value}:00+03:00`);
  if (Number.isNaN(date.getTime())) return null;
  const local = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(date)
    .replace(", ", "T");
  return local === value ? date.toISOString() : null;
}

export function buildConsultationSlotPreview(
  input: SlotPreviewInput,
  now = Date.now(),
): SlotPreview[] {
  const { startDate, startTime, endTime, durationMinutes, breakMinutes, repeatDays } = input;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
    !/^\d{2}:\d{2}$/.test(startTime) ||
    !/^\d{2}:\d{2}$/.test(endTime)
  ) {
    throw new Error("Укажите дату и время");
  }
  if (
    !Number.isInteger(durationMinutes) ||
    durationMinutes < 15 ||
    durationMinutes > 240 ||
    !Number.isInteger(breakMinutes) ||
    breakMinutes < 0 ||
    breakMinutes > 180
  ) {
    throw new Error("Проверьте длительность и перерыв между консультациями");
  }
  const startOfDay = Date.parse(`${startDate}T00:00:00Z`);
  const lastDate = input.endDate || startDate;
  const endOfDay = Date.parse(`${lastDate}T00:00:00Z`);
  if (!Number.isFinite(startOfDay) || !Number.isFinite(endOfDay) || endOfDay < startOfDay)
    throw new Error("Дата окончания должна быть не раньше начальной");
  if (endOfDay - startOfDay > 366 * 86400000)
    throw new Error("Повторяющееся расписание можно открыть максимум на год");
  const [startHour, startMinute] = startTime.split(":").map(Number);
  const [endHour, endMinute] = endTime.split(":").map(Number);
  const dayStartMinutes = startHour * 60 + startMinute;
  const dayEndMinutes = endHour * 60 + endMinute;
  if (dayEndMinutes <= dayStartMinutes)
    throw new Error("Время окончания должно быть позже времени начала");
  const selectedDays = [...new Set(repeatDays)];
  if (input.endDate && selectedDays.length === 0)
    throw new Error("Выберите хотя бы один день недели");

  const slots: SlotPreview[] = [];
  for (let day = startOfDay; day <= endOfDay; day += 86400000) {
    const weekday = new Date(day).getUTCDay();
    if (input.endDate && !selectedDays.includes(weekday)) continue;
    for (
      let minutes = dayStartMinutes;
      minutes + durationMinutes <= dayEndMinutes;
      minutes += durationMinutes + breakMinutes
    ) {
      const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
      const mm = String(minutes % 60).padStart(2, "0");
      const slotStart = fromMoscowLocal(`${new Date(day).toISOString().slice(0, 10)}T${hh}:${mm}`);
      const endMinutes = minutes + durationMinutes;
      const endHh = String(Math.floor(endMinutes / 60)).padStart(2, "0");
      const endMm = String(endMinutes % 60).padStart(2, "0");
      const slotEnd = fromMoscowLocal(
        `${new Date(day).toISOString().slice(0, 10)}T${endHh}:${endMm}`,
      );
      if (!slotStart || !slotEnd) throw new Error("Выбранное время не существует");
      if (Date.parse(slotStart) <= now) continue;
      slots.push({ startsAt: slotStart, endsAt: slotEnd });
      if (slots.length > 500) throw new Error("За один раз можно открыть не более 500 слотов");
    }
  }
  return slots;
}
