import { MailCheck, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { Button } from "@/components/clay/button";
import { Alert } from "@/components/clay/feedback";
import { useToast } from "@/components/clay/toast";
import { ApiError } from "@/lib/api";
import { useVerifyCode } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { AuthLayout } from "./auth-layout";

const LENGTH = 6;

export default function VerifyPage() {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const [, navigate] = useLocation();
  const toast = useToast();

  const mode = params.get("mode") === "login" ? "login" : "registration";
  const email = params.get("email") ?? "";
  /** Only ever populated when the server is in console mail mode. */
  const devCode = params.get("dev");

  const verify = useVerifyCode(mode);
  const [digits, setDigits] = useState<string[]>(() => Array(LENGTH).fill(""));
  const [error, setError] = useState<string | null>(null);
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (!email) navigate("/login", { replace: true });
  }, [email, navigate]);

  const code = digits.join("");

  function focusInput(index: number) {
    inputsRef.current[Math.max(0, Math.min(LENGTH - 1, index))]?.focus();
  }

  function setDigit(index: number, value: string) {
    const digit = value.replace(/\D/g, "").slice(-1);
    setDigits((current) => {
      const next = [...current];
      next[index] = digit;
      return next;
    });
    if (digit) focusInput(index + 1);
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      // Deleting an already-empty box should step back, which is what people
      // expect from every other code input they have used.
      event.preventDefault();
      focusInput(index - 1);
      setDigits((current) => {
        const next = [...current];
        next[index - 1] = "";
        return next;
      });
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusInput(index - 1);
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      focusInput(index + 1);
    }
  }

  /** Pasting the whole code from the email must fill every box, not just the first. */
  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, LENGTH);
    if (!pasted) return;
    event.preventDefault();
    const next = Array(LENGTH).fill("");
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
    setDigits(next);
    focusInput(Math.min(pasted.length, LENGTH - 1));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (code.length !== LENGTH) return;
    setError(null);

    try {
      const result = await verify.mutateAsync({ email, code });
      toast.success(result.message);
      navigate("/feed");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "That did not work. Try again.");
      setDigits(Array(LENGTH).fill(""));
      focusInput(0);
    }
  }

  return (
    <AuthLayout
      title="Check your email"
      subtitle={`We sent a ${LENGTH}-digit code to ${email || "your address"}.`}
      footer={
        <Link href="/login" className="font-bold text-primary-strong underline underline-offset-4">
          Use a different account
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {devCode && (
          <Alert tone="info" title="Development mode">
            No mail server is configured, so here is the code:{" "}
            <strong className="font-mono text-base tracking-widest">{devCode}</strong>
          </Alert>
        )}

        {error && <Alert tone="danger">{error}</Alert>}

        <fieldset>
          <legend className="mb-3 block text-sm font-bold text-ink">Verification code</legend>

          <div className="flex justify-center gap-2 sm:gap-3">
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(element) => {
                  inputsRef.current[index] = element;
                }}
                type="text"
                inputMode="numeric"
                // Lets iOS and Android offer the code straight from the SMS/email.
                autoComplete={index === 0 ? "one-time-code" : "off"}
                maxLength={1}
                value={digit}
                onChange={(event) => setDigit(index, event.target.value)}
                onKeyDown={(event) => handleKeyDown(index, event)}
                onPaste={handlePaste}
                onFocus={(event) => event.target.select()}
                aria-label={`Digit ${index + 1} of ${LENGTH}`}
                autoFocus={index === 0}
                className={cn(
                  "clay-well size-12 rounded-clay-sm text-center font-mono text-2xl font-bold text-ink sm:size-14",
                  "border-2 border-transparent transition-colors",
                  "focus:border-primary focus:outline-none focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2",
                  error && "border-danger",
                )}
              />
            ))}
          </div>
        </fieldset>

        <Button
          type="submit"
          size="lg"
          block
          loading={verify.isPending}
          loadingLabel="Checking your code"
          disabled={code.length !== LENGTH}
        >
          {mode === "login" ? (
            <ShieldCheck aria-hidden="true" />
          ) : (
            <MailCheck aria-hidden="true" />
          )}
          Verify and continue
        </Button>

        <p className="text-center text-sm text-muted">
          The code expires in 10 minutes. Nothing arrived? Check spam, or{" "}
          <Link
            href={mode === "login" ? "/login" : "/register"}
            className="font-bold text-primary-strong underline underline-offset-4"
          >
            start again
          </Link>
          .
        </p>
      </form>
    </AuthLayout>
  );
}
