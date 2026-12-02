import { describe, expect, it } from "vitest";

import { validateAgendaDraft } from "@/lib/agenda-validation";

describe("agenda draft validation", () => {
  it("requires a title before saving an agenda item", () => {
    expect(validateAgendaDraft({ kind: "task", title: "  ", startsAt: "", endsAt: "" })).toBe("title");
  });

  it("requires an event start time", () => {
    expect(validateAgendaDraft({ kind: "event", title: "Reunión", startsAt: "", endsAt: "" })).toBe("event-start");
  });

  it("rejects an event whose end is earlier than its start", () => {
    expect(validateAgendaDraft({ kind: "event", title: "Reunión", startsAt: "2026-12-02T10:00", endsAt: "2026-12-02T09:00" })).toBe("date-order");
  });

  it("accepts a task with a title and no due date", () => {
    expect(validateAgendaDraft({ kind: "task", title: "Preparar informe", startsAt: "", endsAt: "" })).toBeNull();
  });
});