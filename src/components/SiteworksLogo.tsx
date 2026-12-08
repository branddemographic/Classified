interface SiteworksLogoProps {
  size?: number;
  className?: string;
}

export function SiteworksLogo({ size = 28, className = '' }: SiteworksLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <rect width="32" height="32" rx="8" fill="#0F172A" />
      <rect x="6" y="7" width="12" height="5" rx="2" fill="#38BDF8" />
      <rect x="6" y="14" width="20" height="4" rx="2" fill="#1D4ED8" />
      <rect x="14" y="20" width="12" height="5" rx="2" fill="#F59E0B" />
      <circle cx="23.5" cy="9.5" r="2.5" fill="#F8FAFC" />
    </svg>
  );
}
