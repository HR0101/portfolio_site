import React from 'react';

export type SkyIconName =
  | 'bus.fill'
  | 'bus'
  | 'bell'
  | 'bell.fill'
  | 'bell.badge.fill'
  | 'bell.slash.fill'
  | 'gearshape'
  | 'questionmark'
  | 'house.fill'
  | 'clock.fill'
  | 'arrow.right'
  | 'arrow.left.arrow.right'
  | 'arrow.turn.down.right'
  | 'chevron.down'
  | 'chevron.right'
  | 'chevron.up.chevron.down'
  | 'location'
  | 'location.fill'
  | 'location.slash.fill'
  | 'hand.tap.fill'
  | 'clock.arrow.circlepath'
  | 'checkmark'
  | 'checkmark.circle.fill'
  | 'exclamationmark.circle'
  | 'exclamationmark.circle.fill'
  | 'exclamationmark.triangle.fill'
  | 'calendar.badge.exclamationmark'
  | 'info.circle'
  | 'mappin.and.ellipse'
  | 'building.2.fill'
  | 'tram.fill'
  | 'cart.fill'
  | 'cloud.rain'
  | 'lock.rectangle.on.rectangle'
  | 'stop.circle'
  | 'trash'
  | 'xmark'
  | 'arrow.up.right.square'
  | 'smallcircle.filled.circle'
  | 'rectangle.dashed'
  | 'arrow.clockwise';

interface SkyIconProps {
  name: SkyIconName;
  size?: number;
  className?: string;
}

/** SF Symbols faithful crisp vector icons for BusTimeApp Web. */
export function SkyIcon({ name, size = 16, className }: SkyIconProps) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': true as const,
    className,
    style: { flexShrink: 0, display: 'inline-block' } as React.CSSProperties,
  };

  switch (name) {
    case 'bus.fill':
    case 'bus':
      return (
        <svg {...common}>
          <rect
            x="4"
            y="3"
            width="16"
            height="15"
            rx="3.5"
            fill={name === 'bus.fill' ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <rect
            x="6.5"
            y="6"
            width="11"
            height="5.5"
            rx="1"
            fill={name === 'bus.fill' ? 'var(--sky-surface-opaque, #fff)' : 'none'}
            stroke={name === 'bus.fill' ? 'none' : 'currentColor'}
            strokeWidth="1.5"
          />
          <circle
            cx="8"
            cy="14.7"
            r="1.15"
            fill={name === 'bus.fill' ? 'var(--sky-surface-opaque, #fff)' : 'currentColor'}
          />
          <circle
            cx="16"
            cy="14.7"
            r="1.15"
            fill={name === 'bus.fill' ? 'var(--sky-surface-opaque, #fff)' : 'currentColor'}
          />
          <path d="M7 18v2.2M17 18v2.2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'bell':
      return (
        <svg {...common}>
          <path
            d="M18 8.5a6 6 0 1 0-12 0c0 5-2 6.8-2 6.8h16s-2-1.8-2-6.8Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M10.2 18.8a2 2 0 0 0 3.6 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'bell.fill':
      return (
        <svg {...common}>
          <path
            d="M18 8.5a6 6 0 1 0-12 0c0 5-2 6.8-2 6.8h16s-2-1.8-2-6.8Z"
            fill="currentColor"
          />
          <path d="M10 18.8a2.2 2.2 0 0 0 4 0" fill="currentColor" />
        </svg>
      );

    case 'bell.badge.fill':
      return (
        <svg {...common}>
          <path
            d="M15.8 5.2a6 6 0 0 0-9.8 3.3c0 5-2 6.8-2 6.8h16s-1.5-1.3-1.9-4.5"
            fill="currentColor"
          />
          <path d="M10 18.8a2.2 2.2 0 0 0 4 0" fill="currentColor" />
          <circle cx="18.2" cy="6.2" r="3.4" fill="currentColor" />
        </svg>
      );

    case 'bell.slash.fill':
      return (
        <svg {...common}>
          <path
            d="M18 14.5V8.5a6 6 0 0 0-8.8-5.3M6.2 7.4A6 6 0 0 0 6 8.5c0 5-2 6.8-2 6.8h12"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M10.2 18.8a2 2 0 0 0 3.6 0M3.5 3.5l17 17" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );

    case 'gearshape':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M19.4 15a1.6 1.6 0 0 0 .33 1.78l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.6 1.6 0 0 0-1.78-.33 1.6 1.6 0 0 0-1 1.48V21a2 2 0 0 1-4 0v-.09a1.6 1.6 0 0 0-1.05-1.48 1.6 1.6 0 0 0-1.78.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.6 1.6 0 0 0 .33-1.78 1.6 1.6 0 0 0-1.48-1H3a2 2 0 0 1 0-4h.09a1.6 1.6 0 0 0 1.48-1.05 1.6 1.6 0 0 0-.33-1.78l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.6 1.6 0 0 0 1.78.33H9a1.6 1.6 0 0 0 1-1.48V3a2 2 0 0 1 4 0v.09a1.6 1.6 0 0 0 1 1.48 1.6 1.6 0 0 0 1.78-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.6 1.6 0 0 0-.33 1.78V9c.2.64.8 1.08 1.48 1.1H21a2 2 0 0 1 0 4h-.09a1.6 1.6 0 0 0-1.51 1Z"
            stroke="currentColor"
            strokeWidth="1.7"
          />
        </svg>
      );

    case 'questionmark':
      return (
        <svg {...common}>
          <path
            d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.7-3 4.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="12" cy="18" r="1.15" fill="currentColor" />
        </svg>
      );

    case 'house.fill':
      return (
        <svg {...common}>
          <path
            d="M3.5 10.6 12 3.8l8.5 6.8v9a1.4 1.4 0 0 1-1.4 1.4h-4.3v-5.5a1 1 0 0 0-1-1h-3.6a1 1 0 0 0-1 1V21H4.9a1.4 1.4 0 0 1-1.4-1.4v-9Z"
            fill="currentColor"
          />
        </svg>
      );

    case 'clock.fill':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9.5" fill="currentColor" />
          <path
            d="M12 7v5.2l3.4 2"
            stroke="var(--sky-tab-cutout, #fff)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'arrow.right':
      return (
        <svg {...common}>
          <path
            d="M4.5 12h14.5m-5.5-5.5 5.8 5.5-5.8 5.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'arrow.left.arrow.right':
      return (
        <svg {...common}>
          <path
            d="M19.5 8H5.2m4-3.8L5 8l4.2 3.8M4.5 16h14.3m-4-3.8L19 16l-4.2 3.8"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'arrow.turn.down.right':
      return (
        <svg {...common}>
          <path
            d="M5 4.5v9a2 2 0 0 0 2 2h12m-4-4 4 4-4 4"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'chevron.down':
      return (
        <svg {...common}>
          <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'chevron.right':
      return (
        <svg {...common}>
          <path d="m9 6 6 6-6 6" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'chevron.up.chevron.down':
      return (
        <svg {...common}>
          <path
            d="m7.5 9.5 4.5-4.5 4.5 4.5M7.5 14.5 12 19l4.5-4.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'location':
      return (
        <svg {...common}>
          <path
            d="M20 4 3.5 11.2l7 1.8 1.8 7L20 4Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'location.fill':
      return (
        <svg {...common}>
          <path d="M20.5 3.5 3 11.2l7.2 2 2 7.3 8.3-17Z" fill="currentColor" />
        </svg>
      );

    case 'location.slash.fill':
      return (
        <svg {...common}>
          <path d="m14.8 14.8 5.2-11-11 5.2m-1.5 1.5-4 1.7 7 1.9 1.9 7 1.7-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="m4 4 16 16" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );

    case 'hand.tap.fill':
      return (
        <svg {...common}>
          <path
            d="M11 11V5.8a1.6 1.6 0 1 1 3.2 0V11h1.3a2 2 0 0 1 2 1.8l.5 4.7A3.5 3.5 0 0 1 14.5 21H11a4 4 0 0 1-3.6-2.2l-2-4a1.5 1.5 0 0 1 2.4-1.8l1.2 1.2V11Z"
            fill="currentColor"
          />
          <path d="M8.5 4.2a4.5 4.5 0 0 1 8.2 0" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'clock.arrow.circlepath':
      return (
        <svg {...common}>
          <path
            d="M4.2 11a8 8 0 1 1 2.3 6.7M4.2 6.8V11h4.2"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M12 7.8V12l3 1.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'checkmark':
      return (
        <svg {...common}>
          <path d="m5 12.5 4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'checkmark.circle.fill':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9.5" fill="currentColor" />
          <path
            d="m8.2 12.2 2.6 2.6 5.2-5.4"
            stroke="var(--sky-surface-opaque, #fff)"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'exclamationmark.circle':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9.2" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 7.8v5.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="12" cy="16.2" r="1.1" fill="currentColor" />
        </svg>
      );

    case 'exclamationmark.circle.fill':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9.5" fill="currentColor" />
          <path d="M12 7.5v5.3" stroke="var(--sky-surface-opaque, #fff)" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="12" cy="16.3" r="1.2" fill="var(--sky-surface-opaque, #fff)" />
        </svg>
      );

    case 'exclamationmark.triangle.fill':
      return (
        <svg {...common}>
          <path
            d="M10.4 4.2a1.8 1.8 0 0 1 3.2 0l7.4 13.5a1.8 1.8 0 0 1-1.6 2.7H4.6a1.8 1.8 0 0 1-1.6-2.7l7.4-13.5Z"
            fill="currentColor"
          />
          <path d="M12 9.5v4.3" stroke="var(--sky-surface-opaque, #fff)" strokeWidth="2" strokeLinecap="round" />
          <circle cx="12" cy="16.8" r="1.1" fill="var(--sky-surface-opaque, #fff)" />
        </svg>
      );

    case 'calendar.badge.exclamationmark':
      return (
        <svg {...common}>
          <rect x="3" y="4.5" width="16" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M7.5 2.5v3.5M14.5 2.5v3.5M3 9.2h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="18.2" cy="17.5" r="4" fill="currentColor" />
          <path d="M18.2 15.6v2.1" stroke="var(--sky-surface-opaque, #fff)" strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="18.2" cy="19.3" r=".75" fill="var(--sky-surface-opaque, #fff)" />
        </svg>
      );

    case 'info.circle':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9.2" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 11.2v5.3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="12" cy="8" r="1.1" fill="currentColor" />
        </svg>
      );

    case 'mappin.and.ellipse':
      return (
        <svg {...common}>
          <circle cx="12" cy="7.5" r="3.2" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 10.7v6.3M7.5 18.2c0 1.3 2 2.3 4.5 2.3s4.5-1 4.5-2.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'building.2.fill':
      return (
        <svg {...common}>
          <rect x="3.5" y="4" width="9" height="16.5" rx="1.2" fill="currentColor" />
          <rect x="13.5" y="9" width="7" height="11.5" rx="1.2" fill="currentColor" />
        </svg>
      );

    case 'tram.fill':
      return (
        <svg {...common}>
          <rect x="6" y="4" width="12" height="14" rx="3" fill="currentColor" />
          <path d="M8.5 18 6.5 21M15.5 18l2 3M9.5 2.8h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'cart.fill':
      return (
        <svg {...common}>
          <path
            d="M3 4.5h2.4l2.2 10.2h10.8l2-7.5H6.3"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="9.2" cy="18.8" r="1.6" fill="currentColor" />
          <circle cx="16.8" cy="18.8" r="1.6" fill="currentColor" />
        </svg>
      );

    case 'cloud.rain':
      return (
        <svg {...common}>
          <path
            d="M6.8 14.5h10.5a3.7 3.7 0 0 0 .5-7.3 5 5 0 0 0-9.6-1.4A3.8 3.8 0 0 0 6.8 14.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="m8.8 17.5-1 2.5m4.2-2.5-1 2.5m4.2-2.5-1 2.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'lock.rectangle.on.rectangle':
      return (
        <svg {...common}>
          <rect x="3.5" y="6.5" width="15" height="12" rx="2.2" stroke="currentColor" strokeWidth="1.8" />
          <path d="M7.5 6.5V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-1" stroke="currentColor" strokeWidth="1.8" />
          <rect x="9" y="12" width="4" height="3.2" rx=".7" fill="currentColor" />
          <path d="M10 12v-1a1 1 0 0 1 2 0v1" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );

    case 'stop.circle':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9.2" stroke="currentColor" strokeWidth="1.8" />
          <rect x="8.5" y="8.5" width="7" height="7" rx="1.2" fill="currentColor" />
        </svg>
      );

    case 'trash':
      return (
        <svg {...common}>
          <path
            d="M4.5 7h15M9.2 7V4.8a1 1 0 0 1 1-1h3.6a1 1 0 0 1 1 1V7m1.7 0-.8 12.2a1.6 1.6 0 0 1-1.6 1.5H8.9a1.6 1.6 0 0 1-1.6-1.5L6.5 7"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'xmark':
      return (
        <svg {...common}>
          <path d="m6.5 6.5 11 11m0-11-11 11" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );

    case 'arrow.up.right.square':
      return (
        <svg {...common}>
          <rect x="4" y="4" width="16" height="16" rx="3" stroke="currentColor" strokeWidth="1.8" />
          <path d="M9.5 14.5 15 9m-4.2 0H15v4.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'smallcircle.filled.circle':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="3.4" fill="currentColor" />
        </svg>
      );

    case 'rectangle.dashed':
      return (
        <svg {...common}>
          <rect
            x="4"
            y="6"
            width="16"
            height="12"
            rx="2.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeDasharray="3.2 2.5"
          />
        </svg>
      );

    case 'arrow.clockwise':
      return (
        <svg {...common}>
          <path
            d="M19.5 11.5a7.5 7.5 0 1 1-2.2-5.3M19.5 4.2v4.2h-4.2"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}
