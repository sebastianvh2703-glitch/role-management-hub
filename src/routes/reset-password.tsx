import { useEffect, useState, type FormEvent } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, CalendarDays, LockKeyhole } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { markSessionIntent } from "@/lib/session-intent";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Restablecer contraseña | Ritmo" },
      { name: "description", content: "Crea una nueva contraseña para volver a tu agenda personal de Ritmo." },
      { property: "og:title", content: "Restablecer contraseña | Ritmo" },
      { property: "og:description", content: "Crea una nueva contraseña para volver a tu agenda personal de Ritmo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY") {
        markSessionIntent(true);
        setRecoveryReady(true);
      }
    });
    const recoveryType = new URLSearchParams(window.location.hash.slice(1)).get("type");
    if (recoveryType === "recovery") {
      markSessionIntent(true);
      setRecoveryReady(true);
    }
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    if (password.length < 8) {
      setNotice({ kind: "error", text: "Usa una contraseña de al menos 8 caracteres." });
      return;
    }
    if (password !== confirmation) {
      setNotice({ kind: "error", text: "Las contraseñas no coinciden." });
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setNotice({ kind: "error", text: error.message });
      return;
    }
    markSessionIntent(true);
    setNotice({ kind: "success", text: "Tu contraseña fue actualizada. Te llevaremos a tu agenda." });
    window.setTimeout(() => void navigate({ to: "/" }), 900);
  }

  return (
    <main className="grid min-h-svh place-items-center bg-background px-5 py-10 text-foreground">
      <section className="w-full max-w-md">
        <Link to="/" className="mb-8 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" aria-hidden="true" />Volver a Ritmo</Link>
        <div className="mb-7 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground"><CalendarDays className="size-5" aria-hidden="true" /></span><span className="text-lg font-bold">Ritmo</span></div>
        <h1 className="text-3xl font-semibold">Restablecer contraseña</h1>
        <p className="mt-2 text-sm text-muted-foreground">Elige una nueva contraseña para tu cuenta.</p>
        {recoveryReady ? (
          <form className="mt-7 space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2"><Label htmlFor="new-password">Nueva contraseña</Label><div className="relative"><LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><Input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} className="pl-9" /></div></div>
            <div className="space-y-2"><Label htmlFor="confirm-new-password">Confirmar contraseña</Label><Input id="confirm-new-password" type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></div>
            {notice && <p className={notice.kind === "success" ? "auth-notice auth-notice-success" : "auth-notice auth-notice-error"} role="status" aria-live="polite">{notice.text}</p>}
            <Button type="submit" className="w-full" disabled={busy}>{busy ? "Guardando…" : "Actualizar contraseña"}</Button>
          </form>
        ) : (
          <div className="mt-7 space-y-4"><p className="text-sm text-muted-foreground">Abre el enlace de recuperación que enviamos a tu correo para elegir una contraseña nueva.</p><Button asChild variant="outline" className="w-full"><Link to="/">Ir al inicio</Link></Button></div>
        )}
      </section>
    </main>
  );
}