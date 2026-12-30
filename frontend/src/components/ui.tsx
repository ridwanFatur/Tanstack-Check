import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import type { Meta } from "../api";

export function Section({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <header>
        <h2 className="text-xl font-bold">{title}</h2>
        {subtitle && <p className="text-sm text-slate-600 mt-1">{subtitle}</p>}
      </header>
      {children}
    </section>
  );
}

export function Card({ title, right, children }: { title?: ReactNode; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
      {(title || right) && (
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">{title}</h3>
          {right}
        </div>
      )}
      {children}
    </div>
  );
}

const noteStyles = {
  info: "bg-blue-50 border-blue-200 text-blue-900",
  ok: "bg-emerald-50 border-emerald-200 text-emerald-900",
  warn: "bg-amber-50 border-amber-200 text-amber-900",
  bad: "bg-rose-50 border-rose-200 text-rose-900",
};

export function Note({ kind = "info", children }: { kind?: keyof typeof noteStyles; children: ReactNode }) {
  return <div className={`rounded-lg border px-3 py-2 text-sm leading-relaxed ${noteStyles[kind]}`}>{children}</div>;
}

const btnStyles = {
  primary: "bg-blue-600 text-white hover:bg-blue-700",
  secondary: "bg-slate-100 text-slate-800 hover:bg-slate-200 border border-slate-300",
  danger: "bg-rose-600 text-white hover:bg-rose-700",
  ghost: "text-slate-600 hover:bg-slate-100",
};

export function Btn({
  variant = "secondary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof btnStyles }) {
  return (
    <button
      {...props}
      className={`cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${btnStyles[variant]} ${className}`}
    />
  );
}

export function Pill({ on, children, color = "slate" }: { on?: boolean; children: ReactNode; color?: string }) {
  const colors: Record<string, string> = {
    slate: "bg-slate-100 text-slate-700",
    green: "bg-emerald-100 text-emerald-800",
    amber: "bg-amber-100 text-amber-800",
    blue: "bg-blue-100 text-blue-800",
    red: "bg-rose-100 text-rose-800",
    purple: "bg-purple-100 text-purple-800",
  };
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 font-mono text-[11px] ${
        on === false ? "bg-slate-50 text-slate-300 line-through" : colors[color]
      }`}
    >
      {children}
    </span>
  );
}

/** Shows served_at + request_id. A change = a new request to the server. */
export function MetaLine({ meta }: { meta?: Partial<Meta> }) {
  if (!meta?.request_id) return null;
  return (
    <p className="font-mono text-xs text-slate-500">
      served_at <b className="text-slate-800">{meta.served_at}</b> · request_id{" "}
      <b className="text-slate-800">{meta.request_id}</b>
    </p>
  );
}

type QueryLike = {
  status: string;
  fetchStatus: string;
  isStale: boolean;
  isPlaceholderData?: boolean;
  failureCount?: number;
};

/** Summary of the important useQuery state. */
export function QueryState({ q }: { q: QueryLike }) {
  return (
    <div className="flex flex-wrap gap-1">
      <Pill color={q.status === "success" ? "green" : q.status === "error" ? "red" : "amber"}>status: {q.status}</Pill>
      <Pill color={q.fetchStatus === "fetching" ? "blue" : q.fetchStatus === "paused" ? "amber" : "slate"}>
        fetchStatus: {q.fetchStatus}
      </Pill>
      <Pill color={q.isStale ? "amber" : "green"}>{q.isStale ? "stale" : "fresh"}</Pill>
      {q.isPlaceholderData && <Pill color="purple">placeholderData</Pill>}
      {!!q.failureCount && <Pill color="red">failureCount: {q.failureCount}</Pill>}
    </div>
  );
}

type MutationLike = { status: string; isPending: boolean; submittedAt: number; failureCount: number };

export function MutationState({ m }: { m: MutationLike }) {
  return (
    <div className="flex flex-wrap gap-1">
      <Pill color={m.status === "success" ? "green" : m.status === "error" ? "red" : m.isPending ? "blue" : "slate"}>
        status: {m.status}
      </Pill>
      {m.submittedAt > 0 && <Pill>submittedAt: {new Date(m.submittedAt).toLocaleTimeString()}</Pill>}
    </div>
  );
}

export function Select<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-slate-600">{label}</span>
      <select
        className="rounded border border-slate-300 bg-white px-2 py-1"
        value={String(value)}
        onChange={(e) => {
          const found = options.find((o) => String(o.value) === e.target.value);
          if (found) onChange(found.value);
        }}
      >
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`rounded border border-slate-300 px-2 py-1 text-sm ${props.className ?? ""}`} />;
}

export function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[12px] text-slate-800">{children}</code>;
}

export function PostRow({ title, sub, right, dim }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; dim?: boolean }) {
  return (
    <li className={`flex items-center justify-between gap-2 py-1.5 ${dim ? "opacity-50" : ""}`}>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{title}</p>
        {sub && <p className="truncate text-xs text-slate-500">{sub}</p>}
      </div>
      {right && <div className="flex shrink-0 gap-1">{right}</div>}
    </li>
  );
}
