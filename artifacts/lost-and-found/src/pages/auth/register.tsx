import { CheckCircle2, Eye, EyeOff, UserPlus } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/clay/button";
import { Alert } from "@/components/clay/feedback";
import { Field, Input, Label, Select } from "@/components/clay/field";
import { ApiError } from "@/lib/api";
import { useLookupOrganization, useRegister } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { AuthLayout } from "./auth-layout";

const MIN_PASSWORD_LENGTH = 10;

export default function RegisterPage() {
  const [, navigate] = useLocation();
  const register = useRegister();
  const lookup = useLookupOrganization();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [department, setDepartment] = useState("");
  const [role, setRole] = useState("student");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  /*
   * Campus check while typing.
   *
   * Registration is gated on the email domain being registered to a campus.
   * Telling someone that only after they have filled in four fields and pressed
   * submit is a waste of their time, so the answer arrives as soon as the
   * address looks complete.
   */
  const [campus, setCampus] = useState<{ ok: boolean; message: string } | null>(null);

  // The debounce timer only guards against a stale *timeout* firing — once a
  // lookup request is actually in flight, clearing the timer can no longer
  // cancel it. Two edits close together can leave two requests racing, and
  // without this the one that resolves last (not the one for the current
  // email) would win. This ref always holds the address currently on screen,
  // so a late response for an address the user has since changed is dropped.
  const currentEmailRef = useRef(email);
  currentEmailRef.current = email;

  useEffect(() => {
    const trimmed = email.trim();
    if (!trimmed.includes("@") || trimmed.endsWith("@")) {
      setCampus(null);
      return;
    }
    const timer = window.setTimeout(() => {
      lookup
        .mutateAsync(trimmed)
        .then((result) => {
          if (currentEmailRef.current.trim() !== trimmed) return;
          setCampus({ ok: result.recognised, message: result.message });
        })
        .catch(() => {
          if (currentEmailRef.current.trim() !== trimmed) return;
          setCampus(null);
        });
    }, 450);
    return () => window.clearTimeout(timer);
    // `lookup` is a stable mutation object; including it would refire on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email]);

  const passwordTooShort = password.length > 0 && password.length < MIN_PASSWORD_LENGTH;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    try {
      const result = await register.mutateAsync({
        name: name.trim(),
        email: email.trim(),
        password,
        role,
        department: department.trim() || undefined,
      });

      navigate(
        `/verify?mode=registration&email=${encodeURIComponent(email.trim())}` +
          (result.devOtp ? `&dev=${result.devOtp}` : ""),
      );
    } catch (error) {
      if (error instanceof ApiError) {
        setFieldErrors(error.fields ?? {});
        setFormError(error.message);
      } else {
        setFormError("Something went wrong. Please try again.");
      }
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Use the email address your campus issued you."
      footer={
        <>
          Already registered?{" "}
          <Link href="/login" className="font-bold text-primary-strong underline underline-offset-4">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {formError && <Alert tone="danger">{formError}</Alert>}

        <Field label="Full name" error={fieldErrors.name} required>
          <Input
            name="name"
            autoComplete="name"
            autoFocus
            placeholder="Alex Morgan"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </Field>

        <Field
          label="Campus email"
          error={fieldErrors.email}
          required
          hint="We send a 6-digit code here to confirm it is yours."
        >
          <Input
            type="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            placeholder="you@campus.edu"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </Field>

        {campus && (
          <p
            // Polite so it does not interrupt typing, but still announced.
            aria-live="polite"
            className={cn(
              "flex items-start gap-2 rounded-clay-sm p-3 text-sm",
              campus.ok
                ? "bg-success-soft text-success-strong"
                : "bg-warning-soft text-warning-strong",
            )}
          >
            {campus.ok && <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
            <span className="text-balance-pretty">{campus.message}</span>
          </p>
        )}

        <Field
          label="Password"
          error={fieldErrors.password}
          required
          hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        >
          <div className="relative">
            <Input
              type={showPassword ? "text" : "password"}
              name="password"
              autoComplete="new-password"
              placeholder="••••••••••"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="pr-14"
              minLength={MIN_PASSWORD_LENGTH}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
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

        {passwordTooShort && (
          <p className="-mt-3 text-sm font-semibold text-warning-strong" aria-live="polite">
            {MIN_PASSWORD_LENGTH - password.length} more characters needed.
          </p>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="role-select">I am a</Label>
            <Select
              id="role-select"
              value={role}
              onChange={(event) => setRole(event.target.value)}
              name="role"
            >
              <option value="student">Student</option>
              <option value="faculty">Faculty</option>
            </Select>
          </div>

          <Field label="Department" hint="Optional">
            <Input
              name="department"
              autoComplete="organization-title"
              placeholder="Computer Science"
              value={department}
              onChange={(event) => setDepartment(event.target.value)}
            />
          </Field>
        </div>

        {/*
          Staff and administrator accounts are deliberately absent from this
          form. Elevation happens only through an existing administrator; the
          previous version accepted a role from this request and granted the
          admin panel to anyone who asked for it.
        */}
        <p className="rounded-clay-sm bg-sunken p-3 text-xs leading-relaxed text-muted">
          Staff and administrator access is granted by your campus administrator after you register.
        </p>

        <Button
          type="submit"
          size="lg"
          block
          loading={register.isPending}
          loadingLabel="Creating your account"
          disabled={campus?.ok === false}
        >
          <UserPlus aria-hidden="true" />
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
