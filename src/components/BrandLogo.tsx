import {
  BRAND_LOGO_ARM_A_PATH,
  BRAND_LOGO_ARM_B_PATH,
  BrandLogoVariant,
  getBrandLogoPalette,
} from '../utils/brandLogo';

interface BrandLogoProps {
  size?: number;
  variant?: BrandLogoVariant;
  className?: string;
}

/**
 * Crisp inline SVG cyclone logo (🌀) styled in the app's brand palette.
 */
export function BrandLogo({
  size = 24,
  variant = 'onDark',
  className = '',
}: BrandLogoProps) {
  const palette = getBrandLogoPalette(variant);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {palette.bg && (
        <rect x="0" y="0" width="64" height="64" rx="14" fill={palette.bg} />
      )}
      <path d={BRAND_LOGO_ARM_A_PATH} fill={palette.armA} />
      <path d={BRAND_LOGO_ARM_B_PATH} fill={palette.armB} />
      <circle
        cx="32"
        cy="32"
        r="9.8"
        stroke={palette.ring}
        strokeWidth="4.2"
        fill="none"
      />
      <circle cx="32" cy="32" r="3.6" fill={palette.dot} />
    </svg>
  );
}
