import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/clay/button";
import { Alert } from "@/components/clay/feedback";
import { Field, Input } from "@/components/clay/field";
import { useToast } from "@/components/clay/toast";
import { ApiError } from "@/lib/api";
import { keys, useLogin } from "@/lib/queries";
import { AuthLayout } from "./auth-layout";

export default function LoginPage() {
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const toast = useToast();
  const login = useLogin();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function signIn(withEmail: string, withPassword: string) {
    setFormError(null);
    setFieldErrors({});

    try {
      const result = await login.mutateAsync({ email: withEmail.trim(), password: withPassword });

      // Two-step verification: hand off to the code screen carrying the address.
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
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void signIn(email, password);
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

        <Button type="submit" size="lg" block loading={login.isPending} loadingLabel="Signing in">
          <LogIn aria-hidden="true" />
          Sign in
        </Button>
      </form>
    </AuthLayout>
  );
}
