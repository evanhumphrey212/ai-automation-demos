import Link from "next/link";

const links = [
  { href: "/lead", label: "Lead intake" },
  { href: "/triage", label: "Inbox triage" },
  { href: "/review", label: "Review queue" },
  { href: "/results", label: "Test results" },
];

export const REPO_URL = "https://github.com/evanhumphrey212/ai-automation-demos";

export function SiteNav() {
  return (
    <header className="border-b bg-card">
      <nav aria-label="Main" className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
        <Link href="/" className="mr-auto text-[17px] font-extrabold tracking-tight">
          Demo Co demos
        </Link>
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="text-[15px] text-muted-foreground hover:text-foreground">
            {l.label}
          </Link>
        ))}
        <a href={REPO_URL} className="text-[15px] text-primary hover:underline">
          Code on GitHub
        </a>
      </nav>
    </header>
  );
}
