import Link from 'next/link';

export function AppNav() {
  return (
    <nav className="flex gap-4 text-sm text-slate-600">
      <Link href="/dashboard" className="hover:text-slate-900">
        Dashboard
      </Link>
      <Link href="/plan" className="hover:text-slate-900">
        Plan
      </Link>
      <Link href="/destinations" className="hover:text-slate-900">
        Destinations
      </Link>
      <Link href="/cycles" className="hover:text-slate-900">
        Cycles
      </Link>
    </nav>
  );
}
