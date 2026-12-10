'use client';

export function AdminPrintButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground shadow print:hidden"
    >
      {label}
    </button>
  );
}
