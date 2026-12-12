/* "Built with" strip. Logos are the svgl.app SVGs, downloaded once into
   public/logos (never hotlinked). Vultr and Caddy have no svgl entry, so their
   marks come from Simple Icons (CC0), filled with each brand's colour. Sethu
   publishes no logo we could find, so it is shown as a plain wordmark.
   Only technology the deployment really uses. */

type Logo =
  | { name: string; role: string; src: string; srcDark?: string; w?: number }
  | { name: string; role: string; wordmark: true };

const STACK: Logo[] = [
  { name: "Next.js", role: "App and API", src: "/logos/nextjs_icon_dark.svg" },
  { name: "React", role: "Interface", src: "/logos/react_light.svg", srcDark: "/logos/react_dark.svg" },
  { name: "Prisma", role: "Data access", src: "/logos/prisma.svg", srcDark: "/logos/prisma_dark.svg" },
  { name: "PostgreSQL", role: "Ledger store", src: "/logos/postgresql.svg" },
  { name: "Neon", role: "Managed Postgres", src: "/logos/neon.svg" },
  { name: "Docker", role: "Packaging", src: "/logos/docker.svg" },
  { name: "Tailwind CSS", role: "Styling", src: "/logos/tailwindcss.svg" },
  { name: "Vultr", role: "Compute and object storage", src: "/logos/vultr.svg" },
  { name: "Caddy", role: "TLS reverse proxy", src: "/logos/caddy.svg" },
  { name: "Sethu", role: "DIDs, assets, credentials", wordmark: true },
];

function LogoImg({ src, alt }: { src: string; alt: string }) {
  return <img src={src} alt={alt} width={22} height={22} className="tw-logo h-[22px] w-[22px] object-contain" loading="lazy" decoding="async" />;
}

export function BuiltWith() {
  return (
    <section aria-labelledby="built-with-heading" className="border-b-2 border-[var(--color-ink-rule)] bg-[var(--color-paper-3)]">
      <div className="mx-auto max-w-[1180px] px-4 py-6 sm:px-6">
        <h2 id="built-with-heading" className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--color-muted)]">
          Built with
        </h2>
        <ul className="mt-3 grid grid-cols-2 gap-px border-2 border-[var(--color-ink-rule)] bg-[var(--color-rule)] sm:grid-cols-5">
          {STACK.map((item) => (
            <li key={item.name} className="tw-logo-item group flex min-w-0 items-center gap-2.5 bg-[var(--color-paper-3)] px-3 py-2.5">
              {"wordmark" in item ? (
                <span aria-hidden="true" className="tw-logo tw-wordmark flex h-[22px] shrink-0 items-center px-1 text-[12px] font-extrabold tracking-tight">
                  {item.name}
                </span>
              ) : item.srcDark ? (
                <span className="shrink-0">
                  <span className="tw-when-light"><LogoImg src={item.src} alt={`${item.name} logo`} /></span>
                  <span className="tw-when-dark"><LogoImg src={item.srcDark} alt={`${item.name} logo`} /></span>
                </span>
              ) : (
                <span className="shrink-0"><LogoImg src={item.src} alt={`${item.name} logo`} /></span>
              )}
              <span className="min-w-0">
                <span className="block truncate text-xs font-bold text-[var(--color-ink)]">{item.name}</span>
                <span className="block truncate text-[10px] text-[var(--color-muted)]">{item.role}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
