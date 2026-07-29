import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, LogIn, Zap } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/clay/button";
import { ClayBackpack, ClayIdCard, ClayKeys, ClayLaptop } from "@/components/clay/clay-3d";
import { Alert } from "@/components/clay/feedback";
import { Field, Input } from "@/components/clay/field";
import { useToast } from "@/components/clay/toast";
import { ApiError } from "@/lib/api";
import { keys, useDemoAccounts, useLogin } from "@/lib/queries";
import type { DemoAccount } from "@/lib/types";
import { AuthLayout } from "./auth-layout";

/** A different object per account, so the row is scannable by shape. */
const ACCOUNT_ART = [ClayBackpack, ClayKeys, ClayIdCard, ClayLaptop];
const ACCOUNT_TONE = ["violet", "honey", "sky", "mint"] as const;

export default function LoginPage() {
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const toast = useToast();
  const login = useLogin();

  const demoAccounts = useDemoAccounts();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pendingDemo, setPendingDemo] = useState<string | null>(null);

  async function signIn(withEmail: string, withPassword: string) {
    setFormError(null);
    setFieldErrors({});

    try {
      const result = await login.mutateAsync({ email: withEmail.trim(), password: withPassword });

      // Two-step verification: hand off to the code screen carrying the address.
      // Note this uses the address that was actually submitted, not the field
      // state — a one-tap demo sign-in never touches the field.
      if (result.requiresOtp) {
        navigate(
          `/verify?mode=login&email=${encodeURIComponent(withEmail.trim())}` +
            (result.devOtp ? `&dev=${result.devOtp}` : ""),
        );
        return;
      }

      queryClient.setQueryData(keys.me, result.user);
      toast.success(result.message);
      navigate("/feed");
    } catch (error) {
      if (error instanceof ApiError) {
        setFieldErrors(error.fields ?? {});
        setFormError(error.message);
      } else {
        setFormError("Something went wrong. Please try again.");
      }
    } finally {
      setPendingDemo(null);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void signIn(email, password);
  }

  function handleDemo(account: DemoAccount) {
    // Mirror the choice into the form so the address is visible if sign-in
    // fails — otherwise the error would appear over two empty fields.
    setEmail(account.email);
    setPassword(account.password);
    setPendingDemo(account.email);
    void signIn(account.email, account.password);
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in with your campus email address."
      footer={
        <>
          New here?{" "}
          <Link href="/register" className="font-bold text-primary-strong underline underline-offset-4">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {formError && <Alert tone="danger">{formError}</Alert>}

        <Field label="Campus email" error={fieldErrors.email} required>
          <Input
            type="email"
            name="email"
            // Lets password managers and mobile keyboards do the right thing.
            autoComplete="username"
            inputMode="email"
            autoFocus
            placeholder="you@campus.edu"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </Field>

        <Field label="Password" error={fieldErrors.password} required>
          <div className="relative">
            <Input
              type={showPassword ? "text" : "password"}
              name="password"
              autoComplete="current-password"
              placeholder="••••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="pr-14"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              // aria-pressed makes the toggle state audible; a bare icon swap
              // tells a screen-reader user nothing.
              aria-pressed={showPassword}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-clay-sm text-muted transition-colors hover:bg-sunken hover:text-ink focus-visible:outline-3 focus-visible:outline-ring"
            >
              {showPassword ? (
                <EyeOff className="size-5" aria-hidden="true" />
              ) : (
                <Eye className="size-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </Field>

        {/*
          Driven by the mutation alone, not by whether this particular control
          started it. Suppressing the busy state during a one-tap sign-in left
          the submit button live while a request was already in flight, so the
          form could fire a second sign-in on top of the first.
        */}
        <Button type="submit" size="lg" block loading={login.isPending} loadingLabel="Signing in">
          <LogIn aria-hidden="true" />
          Sign in
        </Button>
      </form>

      {demoAccounts.data && demoAccounts.data.length > 0 && (
        <section aria-labelledby="demo-heading" className="mt-8">
          <div className="mb-4 flex items-center gap-3">
            <span className="h-px flex-1 bg-line" />
            <h2
              id="demo-heading"
              className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-widest text-subtle"
            >
              <Zap className="size-3.5" aria-hidden="true" />
              Or try it instantly
            </h2>
            <span className="h-px flex-1 bg-line" />
          </div>

          <ul className="grid gap-2.5 sm:grid-cols-2">
            {demoAccounts.data.map((account, index) => {
              const Art = ACCOUNT_ART[index % ACCOUNT_ART.length];
              const busy = pendingDemo === account.email;

              return (
                <li key={account.email}>
                  <button
                    type="button"
                    onClick={() => handleDemo(account)}
                    disabled={login.isPending}
                    /*
                     * One accessible name carrying everything the sighted user
                     * gets from the tile. Without it the name would be the
                     * person's name alone, and four buttons would be
                     * indistinguishable in a list of links.
                     */
                    aria-label={`Sign in as ${account.name}, ${account.role}. ${account.description}`}
                    className="clay-sm clay-interactive flex w-full items-center gap-3 p-3 text-left disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span className="grid size-11 shrink-0 place-items-center rounded-clay-sm bg-sunken p-1.5">
                      <Art tone={ACCOUNT_TONE[index % ACCOUNT_TONE.length]} />
                    </span>
                    <span aria-hidden="true" className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-ink">
                        {account.name}
                      </span>
                      <span className="block truncate text-xs capitalize text-muted">
                        {account.role} · {account.description}
                      </span>
                    </span>
                    {busy && (
                      <span
                        aria-hidden="true"
                        className="size-4 shrink-0 animate-spin rounded-pill border-2 border-primary border-t-transparent"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          <p className="mt-3 text-center text-xs text-subtle">
            Every demo account uses the password{" "}
            <code className="rounded-clay-sm bg-sunken px-1.5 py-0.5 font-mono text-ink">
              campus1234
            </code>
          </p>
        </section>
      )}
    </AuthLayout>
  );
}
