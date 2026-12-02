import { createFileRoute } from "@tanstack/react-router";
import { AgendaWorkspace } from "@/components/agenda-workspace";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ritmo — Agenda personal" },
      { name: "description", content: "Organiza tu día, tus tareas y tus eventos en una agenda personal segura y sencilla." },
      { property: "og:title", content: "Ritmo — Agenda personal" },
      { property: "og:description", content: "Organiza tu día, tus tareas y tus eventos en una agenda personal segura y sencilla." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AgendaWorkspace,
});
