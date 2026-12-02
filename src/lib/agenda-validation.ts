export type AgendaKind = "task" | "event";
export type AgendaValidationError = "title" | "event-start" | "date-order";

export function validateAgendaDraft(input: {
  kind: AgendaKind;
  title: string;
  startsAt: string;
  endsAt: string;
}): AgendaValidationError | null {
  if (!input.title.trim()) return "title";
  if (input.kind === "event" && !input.startsAt) return "event-start";

  if (input.startsAt && input.endsAt) {
    const start = Date.parse(input.startsAt);
    const end = Date.parse(input.endsAt);
    if (Number.isFinite(start) && Number.isFinite(end) && end < start) return "date-order";
  }

  return null;
}