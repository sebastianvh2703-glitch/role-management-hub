import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import {
  Bell,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Settings2,
  Sun,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AgendaAuthScreen } from "@/components/agenda-auth-screen";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import { validateAgendaDraft } from "@/lib/agenda-validation";
import { clearSessionIntent, hasSessionIntent } from "@/lib/session-intent";

type AgendaItem = Tables<"agenda_items">;
type Profile = Tables<"profiles">;
type ThemeMode = "light" | "dark" | "colorblind";
type WorkspaceView = "today" | "calendar" | "tasks" | "settings";
type CalendarMode = "day" | "week" | "month";
type AgendaFormState = {
  id?: string;
  kind: "task" | "event";
  title: string;
  description: string;
  category: string;
  priority: "low" | "normal" | "high";
  startsAt: string;
  endsAt: string;
  dueAt: string;
  reminderAt: string;
};

const timezoneOptions = [
  ["America/Lima", "Lima · UTC−5"],
  ["America/Bogota", "Bogotá · UTC−5"],
  ["America/Mexico_City", "Ciudad de México"],
  ["America/Santiago", "Santiago"],
  ["America/Argentina/Buenos_Aires", "Buenos Aires"],
  ["Europe/Madrid", "Madrid"],
  ["UTC", "UTC"],
] as const;

const categoryOptions = [
  ["personal", "Personal"],
  ["trabajo", "Trabajo"],
  ["estudio", "Estudio"],
  ["salud", "Salud"],
  ["familia", "Familia"],
] as const;

const weekdayNames = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function isThemeMode(value: string): value is ThemeMode {
  return value === "light" || value === "dark" || value === "colorblind";
}

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateTimeInput(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function toIso(value: string) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function formatLongDate(date: Date) {
  return new Intl.DateTimeFormat("es-PE", { weekday: "long", day: "numeric", month: "long" }).format(date);
}

function formatTime(value: string | null) {
  if (!value) return "Durante el día";
  return new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

function formatShortDate(value: string | null) {
  if (!value) return "Sin fecha";
  return new Intl.DateTimeFormat("es-PE", { day: "numeric", month: "short" }).format(new Date(value));
}

function itemDate(item: AgendaItem) {
  return item.kind === "event" ? item.starts_at : item.due_at ?? item.starts_at;
}

function sameDay(dateValue: string | null, date: Date) {
  return dateValue ? localDateKey(new Date(dateValue)) === localDateKey(date) : false;
}

function makeDefaultForm(kind: "task" | "event"): AgendaFormState {
  const now = new Date();
  now.setMinutes(Math.ceil(now.getMinutes() / 15) * 15, 0, 0);
  const end = new Date(now.getTime() + 60 * 60 * 1000);
  return {
    kind,
    title: "",
    description: "",
    category: "personal",
    priority: "normal",
    startsAt: kind === "event" ? dateTimeInput(now.toISOString()) : "",
    endsAt: kind === "event" ? dateTimeInput(end.toISOString()) : "",
    dueAt: "",
    reminderAt: "",
  };
}

function makeEditForm(item: AgendaItem): AgendaFormState {
  const base: AgendaFormState = {
    kind: item.kind === "event" ? "event" : "task",
    title: item.title,
    description: item.description,
    category: item.category,
    priority: item.priority === "low" || item.priority === "high" ? item.priority : "normal",
    startsAt: dateTimeInput(item.starts_at),
    endsAt: dateTimeInput(item.ends_at),
    dueAt: dateTimeInput(item.due_at),
    reminderAt: dateTimeInput(item.reminder_at),
  };
  return { ...base, id: item.id };
}

function calendarGrid(cursor: Date, mode: CalendarMode) {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const mondayOffset = (first.getDay() + 6) % 7;
  const gridStart = new Date(first);
  gridStart.setDate(first.getDate() - mondayOffset);
  const length = mode === "month" ? 42 : mode === "week" ? 7 : 1;
  if (mode === "day") return [new Date(cursor)];

  if (mode === "week") {
    const selectedWeekday = (cursor.getDay() + 6) % 7;
    gridStart.setDate(cursor.getDate() - selectedWeekday);
  }

  return Array.from({ length }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    return date;
  });
}

function sortByDate(items: AgendaItem[]) {
  return [...items].sort((a, b) => {
    const first = itemDate(a);
    const second = itemDate(b);
    if (!first && !second) return a.title.localeCompare(b.title, "es");
    if (!first) return 1;
    if (!second) return -1;
    return new Date(first).getTime() - new Date(second).getTime();
  });
}

export function AgendaWorkspace() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [items, setItems] = useState<AgendaItem[]>([]);
  const [loadingSession, setLoadingSession] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState("");
  const [view, setView] = useState<WorkspaceView>("today");
  const [calendarMode, setCalendarMode] = useState<CalendarMode>("month");
  const [calendarCursor, setCalendarCursor] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [taskFilter, setTaskFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [agendaForm, setAgendaForm] = useState<AgendaFormState | null>(null);
  const [savingItem, setSavingItem] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<AgendaItem | null>(null);
  const [profileName, setProfileName] = useState("");
  const [profileTimezone, setProfileTimezone] = useState("America/Lima");
  const [savingProfile, setSavingProfile] = useState(false);
  const notifiedReminders = useRef(new Set<string>());

  useEffect(() => {
    let active = true;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "SIGNED_OUT") {
        setUser(null);
        setProfile(null);
        setItems([]);
        return;
      }
      if (session?.user && (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "PASSWORD_RECOVERY")) {
        if (hasSessionIntent()) {
          setUser(session.user);
        } else {
          void supabase.auth.signOut({ scope: "local" });
          setUser(null);
        }
      }
    });

    void supabase.auth.getUser().then(async ({ data: result, error }) => {
      if (!active) return;
      if (error || !result.user) {
        setUser(null);
        setLoadingSession(false);
        return;
      }
      if (!hasSessionIntent()) {
        await supabase.auth.signOut({ scope: "local" });
        if (active) {
          setUser(null);
          setLoadingSession(false);
        }
        return;
      }
      setUser(result.user);
      setLoadingSession(false);
    }).catch(() => {
      if (active) {
        setUser(null);
        setLoadingSession(false);
      }
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const refreshData = useCallback(async () => {
    if (!user) {
      setProfile(null);
      setItems([]);
      setLoadingData(false);
      return;
    }

    setLoadingData(true);
    setDataError("");
    const [profileResult, itemsResult] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).single(),
      supabase.from("agenda_items").select("*").eq("user_id", user.id).order("starts_at", { ascending: true, nullsFirst: false }).order("due_at", { ascending: true, nullsFirst: false }),
    ]);

    if (profileResult.error || !profileResult.data) {
      setDataError("No se pudo abrir tu perfil. Intenta cargarlo de nuevo.");
      setLoadingData(false);
      return;
    }
    if (itemsResult.error) {
      setDataError("No se pudo cargar tu agenda. Intenta cargarla de nuevo.");
      setLoadingData(false);
      return;
    }

    setProfile(profileResult.data);
    setProfileName(profileResult.data.display_name);
    setProfileTimezone(profileResult.data.timezone);
    setItems(itemsResult.data);
    setLoadingData(false);
  }, [user]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  useEffect(() => {
    const theme = profile && isThemeMode(profile.theme) ? profile.theme : "light";
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.classList.toggle("colorblind", theme === "colorblind");
    document.documentElement.dataset["theme"] = theme;
    return () => {
      document.documentElement.classList.remove("dark", "colorblind");
      delete document.documentElement.dataset["theme"];
    };
  }, [profile?.theme]);

  useEffect(() => {
    if (!profile?.browser_notifications || typeof Notification === "undefined" || Notification.permission !== "granted") return;

    const checkReminders = () => {
      const now = Date.now();
      for (const item of items) {
        if (item.completed || !item.reminder_at || notifiedReminders.current.has(item.id)) continue;
        const reminderTime = new Date(item.reminder_at).getTime();
        if (reminderTime <= now && reminderTime >= now - 60_000) {
          const notification = new Notification(item.kind === "event" ? "Recordatorio de evento" : "Recordatorio de tarea", {
            body: item.title,
            tag: `ritmo-${item.id}`,
          });
          notification.onclick = () => window.focus();
          notifiedReminders.current.add(item.id);
        }
      }
    };

    checkReminders();
    const timer = window.setInterval(checkReminders, 15_000);
    return () => window.clearInterval(timer);
  }, [items, profile?.browser_notifications]);

  const today = new Date();
  const todayItems = useMemo(() => sortByDate(items.filter((item) => sameDay(itemDate(item), today))), [items, today.getDate(), today.getMonth(), today.getFullYear()]);
  const openTasks = useMemo(() => items.filter((item) => item.kind === "task" && !item.completed), [items]);
  const taskItems = useMemo(() => {
    const filtered = items.filter((item) => {
      if (item.kind !== "task") return false;
      if (taskFilter === "open" && item.completed) return false;
      if (taskFilter === "done" && !item.completed) return false;
      const normalized = search.trim().toLowerCase();
      return !normalized || `${item.title} ${item.description} ${item.category}`.toLowerCase().includes(normalized);
    });
    return sortByDate(filtered);
  }, [items, search, taskFilter]);
  const calendarDays = useMemo(() => calendarGrid(calendarCursor, calendarMode), [calendarCursor, calendarMode]);
  const selectedDateItems = useMemo(() => sortByDate(items.filter((item) => sameDay(itemDate(item), selectedDate))), [items, selectedDate.getDate(), selectedDate.getMonth(), selectedDate.getFullYear()]);
  const upcomingReminders = useMemo(() => {
    const now = Date.now();
    const nextDay = now + 24 * 60 * 60 * 1000;
    return sortByDate(items.filter((item) => !item.completed && item.reminder_at && new Date(item.reminder_at).getTime() <= nextDay));
  }, [items]);

  async function updateProfile(patch: Pick<TablesUpdate<"profiles">, "display_name" | "timezone" | "theme" | "browser_notifications">) {
    if (!user) return false;
    setSavingProfile(true);
    const { data, error } = await supabase
      .from("profiles")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", user.id)
      .select("*")
      .single();
    setSavingProfile(false);
    if (error || !data) {
      toast.error("No se pudo guardar tu preferencia.");
      return false;
    }
    setProfile(data);
    setProfileName(data.display_name);
    setProfileTimezone(data.timezone);
    return true;
  }

  async function handleProfileSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const saved = await updateProfile({ display_name: profileName.trim(), timezone: profileTimezone });
    if (saved) toast.success("Perfil actualizado.");
  }

  async function handleThemeChange(theme: ThemeMode) {
    if (profile?.theme === theme) return;
    const saved = await updateProfile({ theme });
    if (saved) toast.success(theme === "colorblind" ? "Modo accesible activado." : "Tema actualizado.");
  }

  async function handleNotificationToggle() {
    if (!profile) return;
    if (profile.browser_notifications) {
      const saved = await updateProfile({ browser_notifications: false });
      if (saved) toast.success("Avisos del navegador desactivados.");
      return;
    }
    if (typeof Notification === "undefined") {
      toast.error("Este navegador no admite avisos del sistema.");
      return;
    }
    if (window.top !== window.self) {
      toast.error("Abre Ritmo en una pestaña independiente para permitir avisos del navegador.");
      return;
    }
    const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (permission !== "granted") {
      toast.error("Permite los avisos de Ritmo desde la configuración del navegador.");
      return;
    }
    const saved = await updateProfile({ browser_notifications: true });
    if (saved) toast.success("Avisos del navegador activados.");
  }

  function openItemDialog(kind: "task" | "event", item?: AgendaItem) {
    setAgendaForm(item ? makeEditForm(item) : makeDefaultForm(kind));
    setDialogOpen(true);
  }

  function closeItemDialog(open: boolean) {
    setDialogOpen(open);
    if (!open) setAgendaForm(null);
  }

  async function saveAgendaItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !agendaForm) return;
    const validation = validateAgendaDraft(agendaForm);
    if (validation) {
      const message = validation === "title" ? "Escribe un título." : validation === "event-start" ? "Elige cuándo será el evento." : "La hora de fin debe ser posterior al inicio.";
      toast.error(message);
      return;
    }

    const values: TablesUpdate<"agenda_items"> = {
      kind: agendaForm.kind,
      title: agendaForm.title.trim(),
      description: agendaForm.description.trim(),
      category: agendaForm.category,
      priority: agendaForm.priority,
      starts_at: agendaForm.kind === "event" ? toIso(agendaForm.startsAt) : null,
      ends_at: agendaForm.kind === "event" ? toIso(agendaForm.endsAt) : null,
      due_at: agendaForm.kind === "task" ? toIso(agendaForm.dueAt) : null,
      reminder_at: toIso(agendaForm.reminderAt),
      updated_at: new Date().toISOString(),
    };

    setSavingItem(true);
    if (agendaForm.id) {
      const { data, error } = await supabase.from("agenda_items").update(values).eq("id", agendaForm.id).eq("user_id", user.id).select("*").single();
      setSavingItem(false);
      if (error || !data) {
        toast.error("No se pudo actualizar este elemento.");
        return;
      }
      setItems((current) => current.map((item) => item.id === data.id ? data : item));
      toast.success("Cambios guardados.");
    } else {
      const insertValues: TablesInsert<"agenda_items"> = { ...values, user_id: user.id, kind: agendaForm.kind, title: agendaForm.title.trim() };
      const { data, error } = await supabase.from("agenda_items").insert(insertValues).select("*").single();
      setSavingItem(false);
      if (error || !data) {
        toast.error("No se pudo guardar en tu agenda.");
        return;
      }
      setItems((current) => [...current, data]);
      toast.success(agendaForm.kind === "event" ? "Evento agregado." : "Tarea agregada.");
    }
    closeItemDialog(false);
  }

  async function toggleTask(item: AgendaItem, completed: boolean) {
    if (!user) return;
    const completedAt = completed ? new Date().toISOString() : null;
    const { data, error } = await supabase
      .from("agenda_items")
      .update({ completed, completed_at: completedAt, updated_at: new Date().toISOString() })
      .eq("id", item.id)
      .eq("user_id", user.id)
      .select("*")
      .single();
    if (error || !data) {
      toast.error("No se pudo actualizar la tarea.");
      return;
    }
    setItems((current) => current.map((currentItem) => currentItem.id === data.id ? data : currentItem));
  }

  async function deleteItem() {
    if (!user || !pendingDelete) return;
    const { error } = await supabase.from("agenda_items").delete().eq("id", pendingDelete.id).eq("user_id", user.id);
    if (error) {
      toast.error("No se pudo eliminar este elemento.");
      return;
    }
    setItems((current) => current.filter((item) => item.id !== pendingDelete.id));
    setPendingDelete(null);
    toast.success("Elemento eliminado.");
  }

  async function handleSignOut() {
    clearSessionIntent();
    await supabase.auth.signOut();
  }

  function changeCalendar(delta: number) {
    const next = new Date(calendarCursor);
    if (calendarMode === "month") next.setMonth(next.getMonth() + delta);
    else if (calendarMode === "week") next.setDate(next.getDate() + 7 * delta);
    else next.setDate(next.getDate() + delta);
    setCalendarCursor(next);
    setSelectedDate(next);
  }

  function navigateTo(nextView: WorkspaceView) {
    setView(nextView);
    setMobileMenuOpen(false);
    setNotificationsOpen(false);
  }

  if (loadingSession) {
    return <main className="grid min-h-svh place-items-center bg-background text-foreground"><p className="text-sm text-muted-foreground" role="status">Abriendo Ritmo…</p></main>;
  }

  if (!user) return <AgendaAuthScreen />;

  if (loadingData || !profile) {
    return (
      <main className="grid min-h-svh place-items-center bg-background px-5 text-foreground">
        <div className="text-center">
          <p className="text-sm text-muted-foreground" role="status">{dataError || "Cargando tu agenda…"}</p>
          {dataError && <Button className="mt-4" onClick={() => void refreshData()}>Intentar de nuevo</Button>}
        </div>
      </main>
    );
  }

  const activeTheme = isThemeMode(profile.theme) ? profile.theme : "light";
  const firstName = profile.display_name.trim().split(/\s+/)[0] || "amigo";
  const pageTitle = view === "today" ? "Mi día" : view === "calendar" ? "Calendario" : view === "tasks" ? "Mis tareas" : "Perfil y ajustes";
  const displayDate = view === "calendar" ? new Intl.DateTimeFormat("es-PE", { month: "long", year: "numeric" }).format(calendarCursor) : formatLongDate(new Date());
  const todayCount = todayItems.length;
  const notificationCount = upcomingReminders.filter((item) => item.reminder_at && new Date(item.reminder_at).getTime() >= Date.now()).length;

  function renderNavigation(isMobile = false) {
    const navItems = [
      { key: "today" as const, label: "Mi día", Icon: LayoutDashboard },
      { key: "calendar" as const, label: "Calendario", Icon: CalendarDays },
      { key: "tasks" as const, label: "Tareas", Icon: ListChecks, count: openTasks.length },
      { key: "settings" as const, label: "Perfil y ajustes", Icon: Settings2 },
    ];
    return (
      <>
        <div className="flex items-center gap-3 px-3 py-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"><CalendarDays className="size-5" aria-hidden="true" /></span>
          <span className="text-lg font-bold">Ritmo</span>
          {isMobile && <Button className="ml-auto text-primary-foreground" variant="ghost" size="icon" aria-label="Cerrar menú" onClick={() => setMobileMenuOpen(false)}><X aria-hidden="true" /></Button>}
        </div>
        <div className="px-3 pt-5">
          <p className="px-3 pb-3 text-[11px] font-semibold uppercase text-primary-foreground/60">Tu espacio</p>
          <nav className="space-y-1" aria-label="Navegación principal">
            {navItems.map(({ key, label, Icon, count }) => (
              <Button
                key={key}
                type="button"
                variant="ghost"
                className={`w-full justify-start gap-3 rounded-md px-3 text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground ${view === key ? "bg-primary-foreground/15" : ""}`}
                aria-current={view === key ? "page" : undefined}
                onClick={() => navigateTo(key)}
              >
                <Icon className="size-4" aria-hidden="true" />
                <span className="flex-1 text-left">{label}</span>
                {key === "tasks" && count ? <span className="min-w-6 rounded-full bg-secondary px-1.5 py-0.5 text-center text-[11px] font-semibold text-secondary-foreground">{count}</span> : null}
              </Button>
            ))}
          </nav>
        </div>
        <div className="mt-auto p-3">
          <div className="mb-4 rounded-md border border-primary-foreground/15 p-3">
            <p className="text-xs font-medium">Un paso a la vez</p>
            <p className="mt-1 text-xs text-primary-foreground/65">{openTasks.length} {openTasks.length === 1 ? "pendiente" : "pendientes"} por delante</p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-primary-foreground/15"><div className="h-full rounded-full bg-secondary" /></div>
          </div>
          <Button type="button" variant="ghost" className="w-full justify-start gap-3 text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground" onClick={() => void handleSignOut()}>
            <LogOut className="size-4" aria-hidden="true" /> Cerrar sesión
          </Button>
        </div>
      </>
    );
  }

  function renderItemRow(item: AgendaItem, showDate = false) {
    const event = item.kind === "event";
    return (
      <div key={item.id} className={`agenda-row group flex items-start gap-3 border-b border-border/70 py-4 last:border-b-0 ${item.completed ? "agenda-row-complete" : ""}`}>
        {event ? (
          <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md bg-accent/20 text-accent-foreground"><CalendarPlus className="size-4" aria-hidden="true" /></span>
        ) : (
          <Checkbox className="mt-1" checked={item.completed} onCheckedChange={(checked) => void toggleTask(item, checked === true)} aria-label={item.completed ? `Marcar ${item.title} como pendiente` : `Completar ${item.title}`} />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className={`min-w-0 break-words text-sm font-medium ${item.completed ? "text-muted-foreground line-through" : "text-foreground"}`}>{item.title}</p>
            {item.priority === "high" && <span className="agenda-priority agenda-priority-high">Alta</span>}
            {item.priority === "low" && <span className="agenda-priority agenda-priority-low">Baja</span>}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span>{showDate ? formatShortDate(itemDate(item)) : formatTime(item.starts_at ?? item.due_at)}</span>
            <span aria-hidden="true">·</span><span className="capitalize">{item.category}</span>
            {item.description && <><span aria-hidden="true">·</span><span className="max-w-full break-words">{item.description}</span></>}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Editar ${item.title}`} title="Editar" onClick={() => openItemDialog(event ? "event" : "task", item)}><Pencil aria-hidden="true" /></Button>
          <Button type="button" variant="ghost" size="icon" className="size-8 text-destructive hover:text-destructive" aria-label={`Eliminar ${item.title}`} title="Eliminar" onClick={() => setPendingDelete(item)}><Trash2 aria-hidden="true" /></Button>
        </div>
      </div>
    );
  }

  function renderEmptyState(title: string, text: string, kind: "task" | "event" = "task") {
    return (
      <div className="empty-state py-12 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-secondary text-secondary-foreground"><Sun className="size-5" aria-hidden="true" /></span>
        <p className="mt-4 font-medium">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{text}</p>
        <Button className="mt-5" variant="outline" onClick={() => openItemDialog(kind)}><Plus className="size-4" aria-hidden="true" />Agregar {kind === "event" ? "evento" : "tarea"}</Button>
      </div>
    );
  }

  return (
    <div className="flex min-h-svh bg-background text-foreground">
      <aside className="agenda-sidebar sticky top-0 hidden h-svh w-[250px] shrink-0 flex-col text-primary-foreground xl:flex">{renderNavigation()}</aside>

      <main className="min-w-0 flex-1">
        <header className="agenda-topbar sticky top-0 z-30 flex min-h-16 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-7">
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs capitalize text-muted-foreground">{displayDate}</p>
            <h1 className="truncate text-lg font-semibold">{pageTitle}</h1>
          </div>
          <div className="hidden min-w-[180px] max-w-[280px] flex-1 md:block">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Buscar en tu agenda" placeholder="Buscar en tu agenda" className="h-9 pl-9" />
            </div>
          </div>
          <div className="relative">
            <Button type="button" variant="outline" size="icon" className="relative size-10" aria-label={`Notificaciones${notificationCount ? `, ${notificationCount} pendientes` : ""}`} aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen((open) => !open)}>
              <Bell aria-hidden="true" />
              {notificationCount > 0 && <span className="absolute -right-1 -top-1 grid min-h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground">{notificationCount}</span>}
            </Button>
            {notificationsOpen && (
              <div className="notification-popover absolute right-0 top-12 z-40 w-[min(360px,calc(100vw-2rem))] border border-border bg-popover p-4 text-popover-foreground shadow-lg" role="dialog" aria-label="Notificaciones">
                <div className="flex items-center justify-between gap-3">
                  <div><p className="font-semibold">Próximos avisos</p><p className="mt-1 text-xs text-muted-foreground">Recordatorios para las próximas 24 horas</p></div>
                  <Button type="button" variant="ghost" size="icon" aria-label="Cerrar notificaciones" onClick={() => setNotificationsOpen(false)}><X aria-hidden="true" /></Button>
                </div>
                {upcomingReminders.length ? <div className="mt-3 divide-y divide-border">{upcomingReminders.slice(0, 5).map((item) => <div key={item.id} className="py-3"><p className="text-sm font-medium">{item.title}</p><p className="mt-1 text-xs text-muted-foreground">{formatShortDate(item.reminder_at)} · {formatTime(item.reminder_at)}</p></div>)}</div> : <p className="py-7 text-center text-sm text-muted-foreground">No tienes avisos próximos.</p>}
                <p className="border-t border-border pt-3 text-xs text-muted-foreground">Los avisos del navegador funcionan mientras Ritmo está abierto.</p>
              </div>
            )}
          </div>
          <Button type="button" variant="ghost" className="hidden max-w-[180px] justify-start gap-2 sm:flex" onClick={() => navigateTo("settings")}>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground">{profile.display_name.slice(0, 1).toUpperCase() || "R"}</span>
            <span className="truncate text-sm">{profile.display_name || "Mi perfil"}</span>
          </Button>
          <Button type="button" variant="ghost" size="icon" className="sm:hidden" aria-label="Abrir perfil" onClick={() => navigateTo("settings")}><UserRound aria-hidden="true" /></Button>
        </header>

        <section className="mx-auto w-full max-w-[1440px] px-4 pb-24 pt-6 sm:px-7 sm:pt-8 xl:px-10">
          {view === "today" && (
            <>
              <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Hola, {firstName}</p>
                  <h2 className="mt-1 text-3xl font-semibold leading-tight sm:text-4xl">Tu día, claro y tranquilo.</h2>
                  <p className="mt-2 text-sm capitalize text-muted-foreground">{formatLongDate(new Date())}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={() => openItemDialog("task")}><Plus className="size-4" aria-hidden="true" /> Nueva tarea</Button>
                  <Button type="button" onClick={() => openItemDialog("event")}><CalendarPlus className="size-4" aria-hidden="true" /> Nuevo evento</Button>
                </div>
              </div>

              <div className="mb-8 grid gap-3 sm:grid-cols-3">
                <div className="agenda-stat"><p className="text-xs font-medium uppercase text-muted-foreground">En tu agenda hoy</p><p className="mt-2 text-3xl font-semibold">{todayCount.toString().padStart(2, "0")}</p><p className="mt-1 text-xs text-muted-foreground">eventos y tareas</p></div>
                <div className="agenda-stat"><p className="text-xs font-medium uppercase text-muted-foreground">Pendientes</p><p className="mt-2 text-3xl font-semibold">{openTasks.length.toString().padStart(2, "0")}</p><p className="mt-1 text-xs text-muted-foreground">tareas por completar</p></div>
                <div className="agenda-stat agenda-stat-highlight"><p className="text-xs font-medium uppercase">Próximo recordatorio</p><p className="mt-2 text-xl font-semibold">{upcomingReminders[0]?.title ?? "Sin avisos"}</p><p className="mt-1 text-xs opacity-75">{upcomingReminders[0]?.reminder_at ? formatTime(upcomingReminders[0].reminder_at) : "Todo en calma por ahora"}</p></div>
              </div>

              <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1.55fr)_minmax(280px,0.75fr)]">
                <section className="agenda-panel">
                  <div className="flex items-center justify-between gap-4 border-b border-border px-4 py-4 sm:px-6">
                    <div><h3 className="font-semibold">Hoy</h3><p className="mt-1 text-xs text-muted-foreground">Tu agenda en orden</p></div>
                    <Button type="button" variant="ghost" className="text-sm" onClick={() => navigateTo("calendar")}>Ver calendario <ChevronRight className="size-4" aria-hidden="true" /></Button>
                  </div>
                  <div className="px-4 sm:px-6">
                    {todayItems.length ? todayItems.map((item) => renderItemRow(item)) : renderEmptyState("Este día está despejado", "Agrega un evento o una tarea para empezar.", "event")}
                  </div>
                </section>
                <aside className="space-y-7">
                  <section className="agenda-panel px-4 py-5 sm:px-5">
                    <div className="flex items-center justify-between gap-3">
                      <div><p className="text-xs font-medium uppercase text-muted-foreground">Por hacer</p><h3 className="mt-1 font-semibold">Tus tareas</h3></div>
                      <Button type="button" variant="ghost" size="icon" aria-label="Ver todas las tareas" title="Ver todas las tareas" onClick={() => navigateTo("tasks")}><MoreHorizontal aria-hidden="true" /></Button>
                    </div>
                    <div className="mt-2">
                      {openTasks.length ? sortByDate(openTasks).slice(0, 4).map((item) => renderItemRow(item, true)) : <p className="py-6 text-sm text-muted-foreground">No tienes tareas pendientes.</p>}
                    </div>
                    <Button type="button" variant="outline" className="mt-3 w-full" onClick={() => openItemDialog("task")}><Plus className="size-4" aria-hidden="true" />Agregar tarea</Button>
                  </section>
                  <section className="agenda-note px-5 py-5">
                    <p className="text-xs font-semibold uppercase">Un recordatorio amable</p>
                    <p className="mt-3 text-lg font-medium leading-snug">No todo tiene que resolverse hoy.</p>
                    <p className="mt-2 text-sm opacity-75">Organiza lo importante y deja espacio para ti.</p>
                  </section>
                </aside>
              </div>
            </>
          )}

          {view === "calendar" && (
            <>
              <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                <div><p className="text-sm text-muted-foreground">Un vistazo a tus planes</p><h2 className="mt-1 text-3xl font-semibold capitalize">{new Intl.DateTimeFormat("es-PE", { month: "long", year: "numeric" }).format(calendarCursor)}</h2></div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center border border-border bg-card p-1" role="group" aria-label="Vista del calendario">
                    {(["day", "week", "month"] as const).map((mode) => <Button key={mode} type="button" size="sm" variant={calendarMode === mode ? "secondary" : "ghost"} aria-pressed={calendarMode === mode} onClick={() => setCalendarMode(mode)}>{mode === "day" ? "Día" : mode === "week" ? "Semana" : "Mes"}</Button>)}
                  </div>
                  <Button type="button" variant="outline" size="icon" aria-label="Periodo anterior" onClick={() => changeCalendar(-1)}><ChevronLeft aria-hidden="true" /></Button>
                  <Button type="button" variant="outline" size="icon" aria-label="Periodo siguiente" onClick={() => changeCalendar(1)}><ChevronRight aria-hidden="true" /></Button>
                  <Button type="button" onClick={() => openItemDialog("event")}><Plus className="size-4" aria-hidden="true" />Nuevo evento</Button>
                </div>
              </div>

              <div className="agenda-panel overflow-hidden">
                <div className="grid grid-cols-7 border-b border-border bg-muted/40">
                  {(calendarMode === "day" ? [weekdayNames[(selectedDate.getDay() + 6) % 7] ?? "Día"] : weekdayNames).map((day, index) => <div key={`${day}-${index}`} className="calendar-weekday">{day}</div>)}
                </div>
                <div className={`grid ${calendarMode === "day" ? "grid-cols-1" : "grid-cols-7"}`}>
                  {calendarDays.map((date) => {
                    const dateItems = items.filter((item) => sameDay(itemDate(item), date));
                    const isSelected = localDateKey(date) === localDateKey(selectedDate);
                    const inMonth = date.getMonth() === calendarCursor.getMonth();
                    return (
                      <Button key={localDateKey(date)} type="button" variant="ghost" className={`calendar-cell h-auto min-h-20 items-start justify-start rounded-none border-b border-r border-border p-2 text-left ${calendarMode === "month" && !inMonth ? "text-muted-foreground/50" : ""} ${isSelected ? "calendar-cell-selected" : ""}`} aria-pressed={isSelected} onClick={() => { setSelectedDate(date); setCalendarCursor(date); }}>
                        <span className={`grid size-7 place-items-center rounded-full text-xs ${sameDay(date.toISOString(), new Date()) ? "bg-primary text-primary-foreground" : ""}`}>{date.getDate()}</span>
                        <span className="mt-1 flex w-full flex-col gap-1">
                          {dateItems.slice(0, 2).map((item) => <span key={item.id} className={`calendar-marker ${item.kind === "event" ? "calendar-marker-event" : "calendar-marker-task"}`}>{item.title}</span>)}
                          {dateItems.length > 2 && <span className="text-[10px] text-muted-foreground">+{dateItems.length - 2} más</span>}
                        </span>
                      </Button>
                    );
                  })}
                </div>
              </div>

              <section className="mt-8">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div><p className="text-xs font-medium uppercase text-muted-foreground">Día seleccionado</p><h3 className="mt-1 text-xl font-semibold capitalize">{formatLongDate(selectedDate)}</h3></div>
                  <Button type="button" variant="outline" onClick={() => openItemDialog("task")}><Plus className="size-4" aria-hidden="true" />Añadir tarea</Button>
                </div>
                <div className="agenda-panel px-4 sm:px-6">
                  {selectedDateItems.length ? selectedDateItems.map((item) => renderItemRow(item)) : <p className="py-8 text-sm text-muted-foreground">No hay elementos para este día.</p>}
                </div>
              </section>
            </>
          )}

          {view === "tasks" && (
            <>
              <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                <div><p className="text-sm text-muted-foreground">Una cosa a la vez</p><h2 className="mt-1 text-3xl font-semibold">Mis tareas</h2><p className="mt-2 text-sm text-muted-foreground">{openTasks.length} pendientes · {items.filter((item) => item.kind === "task" && item.completed).length} completadas</p></div>
                <Button type="button" onClick={() => openItemDialog("task")}><Plus className="size-4" aria-hidden="true" />Nueva tarea</Button>
              </div>
              <div className="mb-4 flex flex-wrap items-center gap-2">
                {([ ["all", "Todas"], ["open", "Pendientes"], ["done", "Completadas"] ] as const).map(([key, label]) => <Button key={key} type="button" size="sm" variant={taskFilter === key ? "secondary" : "ghost"} aria-pressed={taskFilter === key} onClick={() => setTaskFilter(key)}>{label}</Button>)}
                <div className="ml-auto w-full md:hidden"><Input value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Buscar tareas" placeholder="Buscar tareas" /></div>
              </div>
              <div className="agenda-panel px-4 sm:px-6">
                {taskItems.length ? taskItems.map((item) => renderItemRow(item, true)) : <div className="py-12 text-center"><p className="font-medium">No hay tareas en esta lista.</p><p className="mt-1 text-sm text-muted-foreground">Agrega una tarea o cambia el filtro.</p></div>}
              </div>
            </>
          )}

          {view === "settings" && (
            <>
              <div className="mb-8"><p className="text-sm text-muted-foreground">Tu cuenta y tus preferencias</p><h2 className="mt-1 text-3xl font-semibold">Perfil y ajustes</h2></div>
              <div className="settings-layout">
                <section className="settings-section">
                  <div className="settings-section-heading"><span className="grid size-10 place-items-center rounded-md bg-secondary text-secondary-foreground"><UserRound className="size-5" aria-hidden="true" /></span><div><h3 className="font-semibold">Tu perfil</h3><p className="mt-1 text-sm text-muted-foreground">La información que aparece en tu agenda</p></div></div>
                  <form className="mt-6 grid gap-4 sm:grid-cols-2" onSubmit={handleProfileSave}>
                    <div className="space-y-2"><Label htmlFor="profile-name">Nombre visible</Label><Input id="profile-name" value={profileName} onChange={(event) => setProfileName(event.target.value)} required /></div>
                    <div className="space-y-2"><Label htmlFor="profile-email">Correo electrónico</Label><Input id="profile-email" value={user.email ?? ""} readOnly aria-readonly="true" className="text-muted-foreground" /></div>
                    <div className="space-y-2 sm:col-span-2"><Label htmlFor="profile-timezone">Zona horaria</Label><Select value={profileTimezone} onValueChange={setProfileTimezone}><SelectTrigger id="profile-timezone"><SelectValue /></SelectTrigger><SelectContent>{timezoneOptions.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div>
                    <div className="sm:col-span-2"><Button type="submit" disabled={savingProfile}>{savingProfile ? "Guardando…" : "Guardar perfil"}</Button></div>
                  </form>
                </section>

                <section className="settings-section">
                  <div className="settings-section-heading"><span className="grid size-10 place-items-center rounded-md bg-accent/20 text-accent-foreground"><Sun className="size-5" aria-hidden="true" /></span><div><h3 className="font-semibold">Apariencia</h3><p className="mt-1 text-sm text-muted-foreground">Elige cómo quieres ver Ritmo</p></div></div>
                  <div className="theme-options mt-5" role="group" aria-label="Tema de color">
                    {([ ["light", "Claro"], ["dark", "Oscuro"], ["colorblind", "Accesible" ] ] as const).map(([value, label]) => <Button key={value} type="button" variant={activeTheme === value ? "secondary" : "outline"} className="theme-option" aria-pressed={activeTheme === value} onClick={() => void handleThemeChange(value)}>{label}</Button>)}
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">El modo accesible refuerza el contraste y distingue categorías con formas y etiquetas, no solo con color.</p>
                </section>

                <section className="settings-section">
                  <div className="settings-section-heading"><span className="grid size-10 place-items-center rounded-md bg-primary/10 text-primary"><Bell className="size-5" aria-hidden="true" /></span><div><h3 className="font-semibold">Avisos</h3><p className="mt-1 text-sm text-muted-foreground">Recordatorios mientras la agenda está abierta</p></div></div>
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
                    <div><p className="text-sm font-medium">Avisos del navegador</p><p className="mt-1 text-xs text-muted-foreground">Se mostrarán en tu dispositivo cuando llegue un recordatorio.</p></div>
                    <Button type="button" variant={profile.browser_notifications ? "secondary" : "outline"} onClick={() => void handleNotificationToggle()}>{profile.browser_notifications ? <><Check className="size-4" aria-hidden="true" />Activados</> : "Activar avisos"}</Button>
                  </div>
                </section>

                <section className="settings-section settings-danger-zone">
                  <div className="settings-section-heading"><span className="grid size-10 place-items-center rounded-md bg-muted text-muted-foreground"><LogOut className="size-5" aria-hidden="true" /></span><div><h3 className="font-semibold">Sesión</h3><p className="mt-1 text-sm text-muted-foreground">Tu agenda se guarda automáticamente en tu cuenta.</p></div></div>
                  <Button type="button" variant="outline" className="mt-5" onClick={() => void handleSignOut()}>Cerrar sesión</Button>
                </section>
              </div>
            </>
          )}
        </section>
      </main>

      <Button type="button" className="mobile-menu-trigger fixed bottom-5 left-0 z-40 h-14 w-[68px] justify-end rounded-l-none rounded-r-full pr-3 shadow-lg xl:hidden" aria-label="Abrir menú" onClick={() => setMobileMenuOpen(true)}><Menu aria-hidden="true" /></Button>
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex xl:hidden" role="presentation">
          <button type="button" className="absolute inset-0 bg-foreground/40" aria-label="Cerrar menú" onClick={() => setMobileMenuOpen(false)} />
          <aside className="agenda-sidebar relative z-10 flex h-full w-[min(300px,85vw)] flex-col text-primary-foreground" aria-label="Menú principal">{renderNavigation(true)}</aside>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={closeItemDialog}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{agendaForm?.id ? "Editar elemento" : agendaForm?.kind === "event" ? "Nuevo evento" : "Nueva tarea"}</DialogTitle>
            <DialogDescription>Guarda lo importante en tu agenda.</DialogDescription>
          </DialogHeader>
          {agendaForm && (
            <form className="space-y-4" onSubmit={saveAgendaItem}>
              <div className="flex gap-2" role="group" aria-label="Tipo de elemento">
                {([ ["task", "Tarea"], ["event", "Evento"] ] as const).map(([kind, label]) => <Button key={kind} type="button" variant={agendaForm.kind === kind ? "secondary" : "outline"} aria-pressed={agendaForm.kind === kind} onClick={() => setAgendaForm((current) => {
                  if (!current) return current;
                  const defaults = makeDefaultForm(kind);
                  return {
                    ...current,
                    kind,
                    startsAt: kind === "event" ? current.startsAt || defaults.startsAt : "",
                    endsAt: kind === "event" ? current.endsAt || defaults.endsAt : "",
                    dueAt: kind === "task" ? current.dueAt : "",
                  };
                })}>{label}</Button>)}
              </div>
              <div className="space-y-2"><Label htmlFor="agenda-title">Título</Label><Input id="agenda-title" value={agendaForm.title} onChange={(event) => setAgendaForm((current) => current ? { ...current, title: event.target.value } : current)} required autoFocus /></div>
              <div className="space-y-2"><Label htmlFor="agenda-description">Notas</Label><textarea id="agenda-description" value={agendaForm.description} onChange={(event) => setAgendaForm((current) => current ? { ...current, description: event.target.value } : current)} rows={3} className="agenda-textarea w-full resize-y border border-input bg-background px-3 py-2 text-sm" /></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2"><Label htmlFor="agenda-category">Categoría</Label><Select value={agendaForm.category} onValueChange={(value) => setAgendaForm((current) => current ? { ...current, category: value } : current)}><SelectTrigger id="agenda-category"><SelectValue /></SelectTrigger><SelectContent>{categoryOptions.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-2"><Label htmlFor="agenda-priority">Prioridad</Label><Select value={agendaForm.priority} onValueChange={(value) => setAgendaForm((current) => current ? { ...current, priority: value as AgendaFormState["priority"] } : current)}><SelectTrigger id="agenda-priority"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="low">Baja</SelectItem><SelectItem value="normal">Normal</SelectItem><SelectItem value="high">Alta</SelectItem></SelectContent></Select></div>
              </div>
              {agendaForm.kind === "event" ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2"><Label htmlFor="agenda-start">Inicio</Label><Input id="agenda-start" type="datetime-local" value={agendaForm.startsAt} onChange={(event) => setAgendaForm((current) => current ? { ...current, startsAt: event.target.value } : current)} required /></div>
                  <div className="space-y-2"><Label htmlFor="agenda-end">Fin</Label><Input id="agenda-end" type="datetime-local" value={agendaForm.endsAt} onChange={(event) => setAgendaForm((current) => current ? { ...current, endsAt: event.target.value } : current)} /></div>
                </div>
              ) : (
                <div className="space-y-2"><Label htmlFor="agenda-due">Fecha límite <span className="font-normal text-muted-foreground">(opcional)</span></Label><Input id="agenda-due" type="datetime-local" value={agendaForm.dueAt} onChange={(event) => setAgendaForm((current) => current ? { ...current, dueAt: event.target.value } : current)} /></div>
              )}
              <div className="space-y-2"><Label htmlFor="agenda-reminder">Recordatorio <span className="font-normal text-muted-foreground">(opcional)</span></Label><Input id="agenda-reminder" type="datetime-local" value={agendaForm.reminderAt} onChange={(event) => setAgendaForm((current) => current ? { ...current, reminderAt: event.target.value } : current)} /></div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => closeItemDialog(false)}>Cancelar</Button>
                <Button type="submit" disabled={savingItem}>{savingItem ? "Guardando…" : agendaForm.id ? "Guardar cambios" : "Agregar a mi agenda"}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={pendingDelete !== null} onOpenChange={(open) => { if (!open) setPendingDelete(null); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>¿Eliminar este elemento?</DialogTitle><DialogDescription>“{pendingDelete?.title ?? "Este elemento"}” dejará de aparecer en tu agenda.</DialogDescription></DialogHeader>
          <DialogFooter><Button type="button" variant="outline" onClick={() => setPendingDelete(null)}>Cancelar</Button><Button type="button" variant="destructive" onClick={() => void deleteItem()}>Eliminar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}