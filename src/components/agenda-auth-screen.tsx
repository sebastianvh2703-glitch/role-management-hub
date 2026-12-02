import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, CalendarDays, Check, Eye, EyeOff, LockKeyhole, Mail, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";
import { clearSessionIntent, markSessionIntent } from "@/lib/session-intent";

type AuthMode = "login" | "signup" | "forgot";

export function AgendaAuthScreen() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const title =
    mode === "signup" ? "Crea tu espacio" : mode === "forgot" ? "Recupera tu acceso" : "Bienvenido de vuelta";
  const subtitle =
    mode === "signup"
      ? "Un lugar propio para todo lo que viene."
      : mode === "forgot"
        ? "Te enviaremos un enlace para crear una contraseña nueva."
        : "Entra y vuelve a tu ritmo.";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      setNotice({ kind: "error", text: "Escribe tu correo para continuar." });
      return;
    }

    if (mode === "forgot") {
      setBusy(true);
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setNotice({ kind: "success", text: "Si el correo está registrado, recibirás un enlace para restablecer tu contraseña." });
      } catch (error) {
        setNotice({ kind: "error", text: error instanceof Error ? error.message : "No se pudo enviar el enlace." });
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === "signup") {
      if (!displayName.trim()) {
        setNotice({ kind: "error", text: "Escribe el nombre que aparecerá en tu agenda." });
        return;
      }
      if (password.length < 8) {
        setNotice({ kind: "error", text: "Usa una contraseña de al menos 8 caracteres." });
        return;
      }
      if (password !== confirmation) {
        setNotice({ kind: "error", text: "Las contraseñas no coinciden." });
        return;
      }
    }

    markSessionIntent(remember);
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: { display_name: displayName.trim() },
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;
        if (data.session) {
          setNotice({ kind: "success", text: "Tu cuenta está lista. Abriendo tu agenda…" });
        } else {
          setNotice({ kind: "success", text: "Revisa tu correo y confirma tu cuenta para empezar a usar la agenda." });
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (error) throw error;
        setNotice({ kind: "success", text: "Acceso correcto. Abriendo tu agenda…" });
      }
    } catch (error) {
      clearSessionIntent();
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "No se pudo completar el acceso." });
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleSignIn() {
    setNotice(null);
    markSessionIntent(remember);
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
      });
      if (result.error) throw result.error;
      if (result.redirected) return;
      setNotice({ kind: "success", text: "Acceso correcto. Abriendo tu agenda…" });
    } catch (error) {
      clearSessionIntent();
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "No se pudo iniciar con Google." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="agenda-auth min-h-svh bg-background text-foreground">
      <div className="grid min-h-svh lg:grid-cols-[minmax(320px,0.9fr)_minmax(480px,1.1fr)]">
        <aside className="auth-showcase relative hidden min-h-svh flex-col justify-between overflow-hidden p-10 text-primary-foreground lg:flex xl:p-14">
          <div className="relative z-10 flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-accent text-accent-foreground">
              <CalendarDays className="size-6" aria-hidden="true" />
            </span>
            <span className="text-xl font-bold">Ritmo</span>
          </div>

          <div className="relative z-10 max-w-xl">
            <p className="mb-5 flex items-center gap-2 text-sm font-medium text-primary-foreground/75">
              <Sparkles className="size-4" aria-hidden="true" />
              MI AGENDA PERSONAL
            </p>
            <h1 className="max-w-lg text-5xl font-semibold leading-[1.08] xl:text-6xl">Tus días, a tu manera.</h1>
            <p className="mt-6 max-w-md text-base leading-7 text-primary-foreground/80">
              Un espacio tranquilo para tus planes, pendientes y todo lo que no quieres olvidar.
            </p>
            <div className="mt-12 flex items-center gap-3" aria-label="Paleta de colores de Ritmo">
              <span className="h-2 w-14 rounded-full bg-accent" />
              <span className="h-2 w-9 rounded-full bg-secondary" />
              <span className="h-2 w-6 rounded-full bg-primary-foreground/70" />
            </div>
          </div>

          <div className="relative z-10 flex items-center justify-between border-t border-primary-foreground/20 pt-5 text-xs text-primary-foreground/70">
            <span>HECHO PARA TU DÍA A DÍA</span>
            <span>01 — 04</span>
          </div>
          <div className="auth-orbit auth-orbit-one" aria-hidden="true" />
          <div className="auth-orbit auth-orbit-two" aria-hidden="true" />
        </aside>

        <section className="flex min-h-svh items-center justify-center px-5 py-10 sm:px-10">
          <div className="w-full max-w-[420px]">
            <div className="mb-10 flex items-center gap-3 lg:hidden">
              <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">
                <CalendarDays className="size-5" aria-hidden="true" />
              </span>
              <span className="text-lg font-bold">Ritmo</span>
            </div>

            <div className="mb-8">
              <p className="mb-3 text-xs font-semibold uppercase text-muted-foreground">Tu agenda, contigo</p>
              <h2 className="text-3xl font-semibold leading-tight">{title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
            </div>

            {mode !== "forgot" && (
              <Button
                type="button"
                variant="outline"
                className="google-auth-button h-11 w-full rounded-md"
                disabled={busy}
                onClick={handleGoogleSignIn}
              >
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                  <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                </svg>
                Continuar con Google
              </Button>
            )}

            {mode !== "forgot" && (
              <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                <span>o usa tu correo</span>
                <span className="h-px flex-1 bg-border" />
              </div>
            )}

            <form className="space-y-4" onSubmit={handleSubmit}>
              {mode === "signup" && (
                <div className="space-y-2">
                  <Label htmlFor="display-name">Nombre visible</Label>
                  <Input
                    id="display-name"
                    autoComplete="name"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    placeholder="Cómo te llamamos"
                    required
                  />
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="auth-email">Correo electrónico</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="pl-9"
                    placeholder="tu@correo.com"
                    required
                  />
                </div>
              </div>

              {mode !== "forgot" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <Label htmlFor="auth-password">Contraseña</Label>
                    {mode === "login" && (
                      <Button type="button" variant="link" className="h-auto p-0 text-xs" onClick={() => { setNotice(null); setMode("forgot"); }}>
                        ¿La olvidaste?
                      </Button>
                    )}
                  </div>
                  <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                    <Input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={mode === "signup" ? "new-password" : "current-password"}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className="pl-9 pr-11"
                      placeholder="Tu contraseña"
                      required
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-1 top-1/2 size-8 -translate-y-1/2"
                      aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                      onClick={() => setShowPassword((value) => !value)}
                    >
                      {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                    </Button>
                  </div>
                </div>
              )}

              {mode === "signup" && (
                <div className="space-y-2">
                  <Label htmlFor="auth-confirm-password">Confirmar contraseña</Label>
                  <Input
                    id="auth-confirm-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirmation}
                    onChange={(event) => setConfirmation(event.target.value)}
                    placeholder="Escríbela de nuevo"
                    required
                  />
                </div>
              )}

              {mode !== "forgot" && (
                <div className="flex items-center gap-2 pt-1">
                  <Checkbox id="remember-session" checked={remember} onCheckedChange={(checked) => setRemember(checked === true)} />
                  <Label htmlFor="remember-session" className="cursor-pointer text-sm font-normal text-muted-foreground">
                    Mantener mi sesión iniciada
                  </Label>
                </div>
              )}

              {notice && (
                <div
                  role="status"
                  aria-live="polite"
                  className={notice.kind === "success" ? "auth-notice auth-notice-success" : "auth-notice auth-notice-error"}
                >
                  {notice.kind === "success" ? <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> : <Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
                  <span>{notice.text}</span>
                </div>
              )}

              <Button type="submit" className="h-11 w-full rounded-md" disabled={busy}>
                {busy ? "Un momento…" : mode === "signup" ? "Crear cuenta" : mode === "forgot" ? "Enviar enlace" : "Iniciar sesión"}
                {!busy && <ArrowRight className="ml-auto size-4" aria-hidden="true" />}
              </Button>
            </form>

            <div className="mt-7 text-center text-sm text-muted-foreground">
              {mode === "login" && (
                <span>¿Aún no tienes cuenta?{" "}<Button variant="link" className="h-auto p-0" onClick={() => { setNotice(null); setMode("signup"); }}>Regístrate</Button></span>
              )}
              {mode === "signup" && (
                <span>¿Ya tienes cuenta?{" "}<Button variant="link" className="h-auto p-0" onClick={() => { setNotice(null); setMode("login"); }}>Inicia sesión</Button></span>
              )}
              {mode === "forgot" && (
                <span>¿Recordaste tu contraseña?{" "}<Button variant="link" className="h-auto p-0" onClick={() => { setNotice(null); setMode("login"); }}>Volver al acceso</Button></span>
              )}
            </div>
            <p className="mt-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <LockKeyhole className="size-3.5" aria-hidden="true" /> Tus datos personales se mantienen privados.
              <Link to="/reset-password" className="sr-only">Restablecer contraseña</Link>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}