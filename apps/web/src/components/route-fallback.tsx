/** Shown while a route guard checks the stored session (the reference's RootLayout fallback). */
export function RouteFallback() {
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-surface-subtle"
      role="status"
      aria-live="polite"
    >
      <div className="h-8 w-8 animate-spin rounded-full border-3 border-brand border-t-transparent" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
