import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 16, ...rest }: IconProps) {
  return { width: size, height: size, viewBox: "0 0 16 16", fill: "none", "aria-hidden": true as const, ...rest };
}

/** Official Cloak mark paths from public/brand/cloak-mark.svg */
export function CloakMark({ size = 22, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size * (29.961 / 27.0002)} viewBox="0 0 27.0002 29.961" fill="none" aria-hidden>
      <path d="M9.52606 29.9591C6.96327 26.4287 6.30979 23.0114 5.59022 18.6994L2.65474 22.7721L9.52606 29.9591Z" fill="#737373" />
      <path d="M18.0716 29.9608C20.6129 26.4667 20.4661 23.0843 21.1796 18.8166L24.8852 22.8475L18.0716 29.9608Z" fill="#737373" />
      <path
        d="M13.3652 0C14.2663 -0.00789571 15.0799 0.493058 16.707 1.49512L23.1387 5.45605C24.4809 6.28263 25.1521 6.69629 25.5439 7.34375C25.9357 7.99118 25.9909 8.77731 26.1006 10.3496L26.8887 21.6563C27.0391 23.8138 27.1144 24.8925 26.5879 25.748C26.0614 26.6036 25.0644 27.0224 23.0703 27.8604L18.0723 29.96L22.8037 24.4512C23.5247 23.6118 23.8855 23.1923 23.8877 22.6914C23.8899 22.1904 23.533 21.7675 22.8193 20.9219L15.5078 12.2588C14.537 11.1084 14.0519 10.5333 13.417 10.5352C12.782 10.5371 12.2997 11.115 11.3359 12.2715L4.19824 20.8369C3.46193 21.7204 3.09331 22.162 3.10937 22.6787C3.12548 23.1954 3.5207 23.6133 4.31055 24.4492L9.49805 29.9395L4.09766 27.8242C2.00842 27.0058 0.96361 26.5965 0.415039 25.7168C-0.133532 24.8371 -0.0417314 23.7186 0.142578 21.4824L1.07031 10.2285C1.19514 8.71396 1.25767 7.95604 1.63477 7.3291C2.01206 6.70209 2.65264 6.29147 3.93262 5.47168L10.0498 1.55371C11.6591 0.523004 12.4641 0.00795918 13.3652 0Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function IconSend(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M8 12.5V3.5M8 3.5L4.5 7M8 3.5L11.5 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconReceive(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M8 3.5V12.5M8 12.5L4.5 9M8 12.5L11.5 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconMove(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M3 6h8.5M11.5 6 9 3.5M11.5 6 9 8.5M13 10H4.5M4.5 10 7 7.5M4.5 10 7 12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconRefresh(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M13 8a5 5 0 1 1-1.2-3.3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M13 3.5V7h-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconLock(p: IconProps) {
  return (
    <svg {...base(p)}>
      <rect x="3.25" y="7" width="9.5" height="6.5" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M5.25 7V5.4a2.75 2.75 0 0 1 5.5 0V7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function IconBack(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M10.5 3.5 5.5 8l5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconCopy(p: IconProps) {
  return (
    <svg {...base(p)}>
      <rect x="5.5" y="5.5" width="7" height="7" rx="1.4" stroke="currentColor" strokeWidth="1.4" />
      <path d="M3.5 10.2V4.2A1.2 1.2 0 0 1 4.7 3h6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function IconCheck(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M3.5 8.2 6.4 11l6.1-6.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconVerifiedX({
  size = 16,
  kind = "blue",
  className,
}: {
  size?: number;
  kind?: "blue" | "business" | "government" | string | null;
  className?: string;
}) {
  const fill = kind === "business" ? "#E2B719" : kind === "government" ? "#829AAB" : "#1D9BF0";
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 22 22" aria-hidden>
      <path
        fill={fill}
        d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816z"
      />
      <path fill="#fff" d="M9.662 14.85 6.233 11.423l1.293-1.302 2.072 2.072 4.4-4.794 1.347 1.246z" />
    </svg>
  );
}

export function IconSettings(p: IconProps) {
  return (
    <svg {...base(p)}>
      <circle cx="8" cy="8" r="2.1" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M8 2.4v1.3M8 12.3v1.3M2.4 8h1.3M12.3 8h1.3M4.05 4.05l.92.92M11.03 11.03l.92.92M11.95 4.05l-.92.92M4.97 11.03l-.92.92"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}
