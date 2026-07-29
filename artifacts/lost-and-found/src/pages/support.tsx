import { ArrowRight, LifeBuoy, MapPin, Send } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { Button } from "@/components/clay/button";
import { Card } from "@/components/clay/card";
import { useAskSupport } from "@/lib/queries";
import type { SupportAction, User } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Entry {
  id: number;
  role: "you" | "assistant";
  text: string;
  actions?: SupportAction[];
}

const SUGGESTIONS = [
  "How does the handover code work?",
  "Someone is falsely claiming my item",
  "How do I claim something?",
  "What are trust points?",
];

/**
 * Help.
 *
 * This replaces an endpoint that returned the literal text "This is a mock
 * response from the College Connect Java Backend" to every user who asked for
 * help. The assistant is a deterministic intent matcher, and every answer ends
 * in a link to the screen that resolves the question — including a route to a
 * human when the question is about a fraudulent claim.
 */
export default function SupportPage({ user }: { user: User }) {
  const ask = useAskSupport();
  const [entries, setEntries] = useState<Entry[]>([
    {
      id: 0,
      role: "assistant",
      text: `Hello ${user.name.split(" ")[0]}. Ask me about reporting, claiming, handover codes, matches, or what to do if a claim does not look genuine.`,
    },
  ]);
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [entries.length]);

  async function send(question: string) {
    const trimmed = question.trim();
    if (!trimmed || ask.isPending) return;

    setEntries((current) => [...current, { id: nextId.current++, role: "you", text: trimmed }]);
    setInput("");

    try {
      const reply = await ask.mutateAsync(trimmed);
      setEntries((current) => [
        ...current,
        { id: nextId.current++, role: "assistant", text: reply.reply, actions: reply.actions },
      ]);
    } catch {
      setEntries((current) => [
        ...current,
        {
          id: nextId.current++,
          role: "assistant",
          text: "I could not reach the server just then. Try again in a moment, or contact your campus lost-and-found desk directly.",
        },
      ]);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="flex items-center gap-2 font-display text-3xl font-bold text-ink">
          <LifeBuoy className="size-7 text-primary" aria-hidden="true" />
          Help
        </h1>
        <p className="mt-1 text-muted">Answers to the things people ask most.</p>
      </header>

      {user.deskLocation && (
        <Card elevation="sm" className="flex items-start gap-3 p-4">
          <MapPin className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <p className="font-bold text-ink">Your campus lost-and-found desk</p>
            <p className="text-sm text-muted">{user.deskLocation}</p>
          </div>
        </Card>
      )}

      <Card elevation="lg" className="flex h-[30rem] flex-col overflow-hidden">
        <div
          role="log"
          aria-live="polite"
          aria-label="Conversation with the help assistant"
          className="flex-1 space-y-4 overflow-y-auto bg-sunken/40 p-5"
        >
          {entries.map((entry) => (
            <div
              key={entry.id}
              className={cn("flex", entry.role === "you" ? "justify-end" : "justify-start")}
            >
              <div
                className={cn(
                  "max-w-[85%] rounded-clay p-4 shadow-clay-sm",
                  entry.role === "you"
                    ? "rounded-br-sm bg-primary text-primary-fg"
                    : "rounded-bl-sm bg-surface text-ink",
                )}
              >
                <p className="whitespace-pre-wrap text-sm leading-relaxed">{entry.text}</p>

                {entry.actions && entry.actions.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {entry.actions.map((action) => (
                      <Button key={action.href} asChild size="sm" variant="secondary">
                        <Link href={action.href}>
                          {action.label}
                          <ArrowRight aria-hidden="true" />
                        </Link>
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {ask.isPending && (
            <p className="text-sm text-muted" aria-hidden="true">
              Looking that up…
            </p>
          )}

          <div ref={endRef} />
        </div>

        <div className="border-t border-line/60 p-3">
          {entries.length <= 1 && (
            <ul className="mb-3 flex flex-wrap gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <li key={suggestion}>
                  <button
                    type="button"
                    onClick={() => void send(suggestion)}
                    className="min-h-9 rounded-pill bg-sunken px-3.5 py-1.5 text-xs font-semibold text-muted transition-colors hover:bg-primary-soft hover:text-primary-strong focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2"
                  >
                    {suggestion}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <form
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              void send(input);
            }}
            className="flex gap-2"
          >
            <label htmlFor="support-input" className="sr-only">
              Ask a question
            </label>
            <input
              id="support-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Type your question…"
              maxLength={500}
              className="clay-well h-11 flex-1 border-2 border-transparent px-4 text-ink placeholder:text-subtle transition-colors focus:border-primary focus:outline-none focus-visible:outline-3 focus-visible:outline-ring focus-visible:outline-offset-2"
            />
            <Button type="submit" size="icon" disabled={!input.trim()} loading={ask.isPending} aria-label="Send question">
              <Send aria-hidden="true" />
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}
