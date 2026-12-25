"use client";

import { useRef, useState } from "react";
import { motion } from "motion/react";
import Link from "next/link";
import { projectTypes, siteConfig, timelines } from "@/lib/data";
import { isEmail } from "@/lib/email";

type FormState = {
  name: string;
  company: string;
  email: string;
  goal: string;
  projectType: string;
  timeline: string;
  details: string;
  privacyAccepted: boolean;
  website: string;
};

const initialState: FormState = {
  name: "",
  company: "",
  email: "",
  goal: "",
  projectType: "",
  timeline: "",
  details: "",
  privacyAccepted: false,
  website: "",
};

function PillGroup({
  label,
  options,
  value,
  onChange,
  invalid,
}: {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
}) {
  return (
    <fieldset data-invalid={invalid || undefined}>
      <legend className="text-[14px] font-medium text-[var(--color-ink)]">{label}</legend>
      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((option) => {
          const active = value === option;
          return (
            <button
              key={option}
              type="button"
              onClick={() => onChange(option)}
              aria-pressed={active}
              className={`min-h-11 max-w-full rounded-full border px-4 py-2.5 text-center text-[13.5px] leading-snug transition-colors duration-200 ${
                active
                  ? "border-transparent bg-[linear-gradient(100deg,var(--color-blue),var(--color-cyan))] text-white shadow-[0_8px_22px_-12px_rgba(37,99,235,0.8)]"
                  : "border-[var(--color-line)] bg-white/75 text-[var(--color-ink-soft)] hover:border-[var(--color-blue)]/40 hover:bg-blue-50/70 hover:text-[var(--color-blue)]"
              }`}
            >
              {option}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export function ContactForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const isSubmitting = useRef(false);
  const [form, setForm] = useState<FormState>(initialState);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [submissionError, setSubmissionError] = useState("");

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  function validate(): boolean {
    const next: Partial<Record<keyof FormState, string>> = {};
    if (!form.name.trim()) next.name = "Enter your name.";
    if (!form.email.trim()) {
      next.email = "Enter your email.";
    } else if (!isEmail(form.email.trim())) {
      next.email = "Enter a valid email address.";
    }
    if (!form.goal.trim()) next.goal = "Tell us what you want to build.";
    if (!form.projectType) next.projectType = "Select a project type.";
    if (!form.privacyAccepted) next.privacyAccepted = "Please acknowledge the Privacy Policy.";
    setErrors(next);
    if (Object.keys(next).length) {
      requestAnimationFrame(() => {
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid] button')?.focus();
      });
    }
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSubmitting.current) return;
    if (!validate()) return;
    isSubmitting.current = true;
    setStatus("loading");
    setSubmissionError("");
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
        signal: controller.signal,
      });

      if (!response.headers.get("content-type")?.includes("application/json")) {
        setSubmissionError(
          response.status === 404 || response.status === 405
            ? "The contact service is currently unavailable."
            : "The contact service returned an unexpected response.",
        );
        throw new Error("Unexpected contact response.");
      }
      const result: { success?: boolean; error?: string } = await response.json();
      if (!response.ok || result.success !== true) {
        const safeMessages = [
          "Please wait a few minutes before trying again.",
          "Please check your details and accept the Privacy Policy.",
          "Your message is too long.",
        ];
        const fallbackMessages: Record<number, string> = {
          400: "Please check your form details.",
          403: "Please refresh this page before sending your enquiry.",
          429: "Please wait a few minutes before trying again.",
          502: "The email service could not deliver your enquiry.",
          503: "Email enquiries are temporarily unavailable.",
        };
        setSubmissionError(
          result.error && safeMessages.includes(result.error)
            ? result.error
            : fallbackMessages[response.status] || "We couldn't confirm your message was sent.",
        );
        throw new Error("Contact request was not confirmed.");
      }
      setStatus("success");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        setSubmissionError("The email service took too long to respond, so delivery could not be confirmed.");
      }
      setStatus("error");
    } finally {
      window.clearTimeout(timeout);
      isSubmitting.current = false;
    }
  }

  if (status === "success") {
    return (
      <motion.div
        role="status"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-3xl border border-blue-200/70 bg-[linear-gradient(145deg,rgba(239,246,255,0.95),rgba(236,254,255,0.82),rgba(245,243,255,0.9))] p-10 text-center shadow-[0_24px_70px_-34px_rgba(37,99,235,0.45)]"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[linear-gradient(100deg,var(--color-blue),var(--color-cyan))]">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
            <path
              d="M4 10.5L8 14.5L16 6"
              stroke="white"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <h3 className="mt-5 text-2xl font-medium tracking-tight text-[var(--color-ink)]">
          Thanks - that&rsquo;s on its way.
        </h3>
        <p className="mt-2 text-[15px] text-[var(--color-ink-soft)]">
          We&rsquo;ll get back to you within one business day.
        </p>
        <button
          type="button"
          onClick={() => {
            setForm({ ...initialState });
            setErrors({});
            setSubmissionError("");
            setStatus("idle");
            requestAnimationFrame(() => {
              formRef.current?.querySelector<HTMLInputElement>("#name")?.focus();
            });
          }}
          className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full bg-[linear-gradient(100deg,var(--color-blue),var(--color-cyan))] px-6 py-3 text-[14px] font-medium text-white shadow-[0_8px_24px_-8px_rgba(37,99,235,0.45)] transition-opacity hover:opacity-90"
        >
          Send another message
        </button>
      </motion.div>
    );
  }

  const fieldClassName =
    "mt-2 w-full rounded-xl border border-blue-100 bg-white/85 px-4 py-3 text-[15px] text-[var(--color-ink)] outline-none transition-[border-color,box-shadow,background-color] placeholder:text-[var(--color-ink-soft)]/40 hover:border-blue-200 focus:border-[var(--color-blue)] focus:bg-white focus:shadow-[0_0_0_4px_rgba(37,99,235,0.09)]";

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate aria-busy={status === "loading"} className="min-w-0">
      <fieldset disabled={status === "loading"} className="min-w-0 space-y-7">
      <div aria-hidden="true" className="hidden">
        <label htmlFor="contact-website">Leave this field empty</label>
        <input id="contact-website" name="website" type="text" value={form.website} onChange={(event) => update("website", event.target.value)} tabIndex={-1} autoComplete="off" />
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="name" className="text-[14px] font-medium text-[var(--color-ink)]">
            Name
          </label>
          <input
            id="name"
            name="name"
            autoComplete="name"
            required
            maxLength={120}
            type="text"
            value={form.name}
            onChange={(e) => update("name", e.target.value)}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "name-error" : undefined}
            className={fieldClassName}
          />
          {errors.name && (
            <p id="name-error" className="mt-1.5 text-[13px] text-red-600">
              {errors.name}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="company" className="text-[14px] font-medium text-[var(--color-ink)]">
            Company
          </label>
          <input
            id="company"
            name="company"
            autoComplete="organization"
            maxLength={160}
            type="text"
            value={form.company}
            onChange={(e) => update("company", e.target.value)}
            className={fieldClassName}
          />
        </div>
      </div>

      <div>
        <label htmlFor="email" className="text-[14px] font-medium text-[var(--color-ink)]">
          Email
        </label>
        <input
          id="email"
          name="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={254}
          type="email"
          value={form.email}
          onChange={(e) => update("email", e.target.value)}
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "email-error" : undefined}
          className={fieldClassName}
        />
        {errors.email && (
          <p id="email-error" className="mt-1.5 text-[13px] text-red-600">
            {errors.email}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="goal" className="text-[14px] font-medium text-[var(--color-ink)]">
          What do you want to build?
        </label>
        <textarea
          id="goal"
          name="goal"
          required
          maxLength={3000}
          rows={3}
          value={form.goal}
          onChange={(e) => update("goal", e.target.value)}
          aria-invalid={Boolean(errors.goal)}
          aria-describedby={errors.goal ? "goal-error" : undefined}
          className={`${fieldClassName} resize-none`}
        />
        {errors.goal && (
          <p id="goal-error" className="mt-1.5 text-[13px] text-red-600">
            {errors.goal}
          </p>
        )}
      </div>

      <div>
        <PillGroup
          label="Project type"
          options={projectTypes}
          value={form.projectType}
          onChange={(v) => update("projectType", v)}
          invalid={Boolean(errors.projectType)}
        />
        {errors.projectType && (
          <p className="mt-1.5 text-[13px] text-red-600">{errors.projectType}</p>
        )}
      </div>

      <PillGroup
        label="Timeline"
        options={timelines}
        value={form.timeline}
        onChange={(v) => update("timeline", v)}
      />

      <div>
        <label htmlFor="details" className="text-[14px] font-medium text-[var(--color-ink)]">
          Project details{" "}
          <span className="font-normal text-[var(--color-ink-soft)]">(optional)</span>
        </label>
        <textarea
          id="details"
          name="details"
          maxLength={6000}
          rows={4}
          value={form.details}
          onChange={(e) => update("details", e.target.value)}
          className={`${fieldClassName} resize-none`}
        />
      </div>

      <div>
        <div className="flex items-start gap-3">
          <input
            id="privacy-accepted"
            type="checkbox"
            checked={form.privacyAccepted}
            onChange={(event) => update("privacyAccepted", event.target.checked)}
            aria-invalid={Boolean(errors.privacyAccepted)}
            aria-describedby={errors.privacyAccepted ? "privacy-error" : undefined}
            className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-[var(--color-blue)]"
          />
          <div className="text-[13px] leading-relaxed text-[var(--color-ink-soft)]">
            <label htmlFor="privacy-accepted" className="cursor-pointer">
              I understand that HTTPier will use my information to review and respond to this enquiry as described in the{" "}
            </label>
            <Link href="/privacy" className="font-medium text-[var(--color-blue)] underline underline-offset-4">
              Privacy Policy
            </Link>
            .
          </div>
        </div>
        {errors.privacyAccepted && (
          <p id="privacy-error" className="mt-1.5 text-[13px] text-red-600">
            {errors.privacyAccepted}
          </p>
        )}
      </div>

      {status === "error" && (
        <p role="alert" className="text-[14px] text-red-600">
          {submissionError || "We couldn't confirm your message was sent."} Your details are still here. Please try again or{" "}
          <a href={`mailto:${siteConfig.email}`} className="underline underline-offset-4">email us directly</a>.
        </p>
      )}

      <button
        type="submit"
        disabled={!form.privacyAccepted || status === "loading"}
        className="group relative inline-flex w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(100deg,var(--color-blue)_0%,var(--color-cyan)_100%)] px-6 py-4 text-[15px] font-medium text-white shadow-[0_8px_24px_-8px_rgba(37,99,235,0.55)] transition-opacity disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none sm:w-auto"
      >
        {status === "loading" ? (
          <>
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            Sending
          </>
        ) : (
          "Let's Build It"
        )}
      </button>
      </fieldset>
    </form>
  );
}
