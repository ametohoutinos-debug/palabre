"use client";

import { ChevronLeft, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { MsgStatus } from "@/lib/types";

export function IconBtn({
  label,
  onClick,
  children,
  active = false,
  className = "",
}: {
  label: string;
  onClick?: () => void;
  children: React.ReactNode;
  active?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-bg2 hover:text-ink ${
        active ? "bg-bg2 text-ink" : ""
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function Btn({
  children,
  onClick,
  variant = "primary",
  type = "button",
  disabled = false,
  full = false,
  className = "",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "outline" | "danger";
  type?: "button" | "submit";
  disabled?: boolean;
  full?: boolean;
  className?: string;
}) {
  const styles = {
    primary:
      "bg-clay text-white hover:bg-claydeep disabled:bg-line2 disabled:text-faint",
    outline:
      "border border-line2 text-ink hover:bg-bg2 disabled:text-faint disabled:border-line",
    ghost: "text-muted hover:bg-bg2 hover:text-ink",
    danger: "border border-clay text-clay hover:bg-claysoft",
  }[variant];
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold transition-colors ${styles} ${
        full ? "w-full" : ""
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="label block text-faint">{label}</span>
      <div className="mt-2">{children}</div>
      {hint && <span className="mt-1.5 block text-[12px] text-faint">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "w-full rounded-xl border border-line bg-raised px-4 py-3 text-[15px] text-ink placeholder:text-faint focus:border-clay focus:outline-none transition-colors";

/** Feuille modale : plein écran sur mobile, panneau centré sur desktop. */
export function Sheet({
  title,
  subtitle,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div
        className="absolute inset-0 anim-fade"
        style={{ background: "var(--scrim)" }}
        onClick={onClose}
      />
      <div
        className={`relative flex max-h-[92dvh] w-full flex-col overflow-hidden border border-line bg-panel anim-sheet sm:max-h-[86dvh] ${
          wide ? "sm:max-w-2xl" : "sm:max-w-lg"
        } sm:rounded-3xl`}
      >
        <header className="flex items-center gap-3 border-b border-line px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-bg2 hover:text-ink"
          >
            <X size={18} />
          </button>
          <div className="min-w-0">
            <h2 className="truncate font-display text-[19px] font-semibold leading-tight">
              {title}
            </h2>
            {subtitle && (
              <p className="truncate text-[12px] text-faint">{subtitle}</p>
            )}
          </div>
        </header>
        <div className="scroll-slim min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {children}
        </div>
      </div>
    </div>
  );
}

export function BackHeader({
  title,
  onBack,
  right,
}: {
  title: string;
  onBack: () => void;
  right?: React.ReactNode;
}) {
  return (
    <header className="flex items-center gap-3 border-b border-line px-3 py-3">
      <button
        type="button"
        onClick={onBack}
        aria-label="Retour"
        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-bg2 hover:text-ink"
      >
        <ChevronLeft size={20} />
      </button>
      <h2 className="flex-1 truncate font-display text-[18px] font-semibold">
        {title}
      </h2>
      {right}
    </header>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="relative h-6 w-11 shrink-0 rounded-full transition-colors"
      style={{ background: checked ? "var(--clay)" : "var(--line-strong)" }}
    >
      <span
        className="absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all"
        style={{ left: checked ? 22 : 2 }}
      />
    </button>
  );
}

/** « en train d'écrire » */
export function Dots({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-end gap-1 ${className}`} aria-hidden>
      <i className="dot-1 h-1.5 w-1.5 rounded-full bg-current" />
      <i className="dot-2 h-1.5 w-1.5 rounded-full bg-current" />
      <i className="dot-3 h-1.5 w-1.5 rounded-full bg-current" />
    </span>
  );
}

/** Coches de statut : envoyé (1), reçu (2), lu (2 + indigo). */
export function Ticks({ status, className = "" }: { status: MsgStatus; className?: string }) {
  if (status === "sent") {
    return (
      <svg viewBox="0 0 14 11" width="14" height="11" className={className} aria-label="Envoyé">
        <path
          d="M1 6 L4.6 9.6 L12 1.8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  const color = status === "read" ? "var(--indigo)" : "currentColor";
  return (
    <svg
      viewBox="0 0 18 11"
      width="18"
      height="11"
      className={className}
      aria-label={status === "read" ? "Lu" : "Reçu"}
    >
      <g fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M1 6 L4.6 9.6 L11.4 2" />
        <path d="M6.6 6 L10.2 9.6 L17 1.8" />
      </g>
    </svg>
  );
}

export function Toast({
  message,
  onClose,
}: {
  message: string | null;
  onClose: () => void;
}) {
  const timer = useRef<number | null>(null);
  useEffect(() => {
    if (!message) return;
    timer.current = window.setTimeout(onClose, 4200);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [message, onClose]);
  if (!message) return null;
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-5 z-[60] flex justify-center px-4"
    >
      <div className="pointer-events-auto flex max-w-md items-center gap-3 rounded-full border border-line bg-panel px-4 py-2.5 text-[13px] shadow-lg anim-sheet">
        <span className="flex-1">{message}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer la notification"
          className="text-faint hover:text-ink"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <span className="label text-faint">{children}</span>
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}
