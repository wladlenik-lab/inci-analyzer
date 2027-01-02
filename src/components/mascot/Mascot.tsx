import { clsx } from 'clsx';
import type { ReactNode } from 'react';

/**
 * Инка — капля сыворотки, которая живёт в приложении. Имя от INCI. Рисуется кодом и
 * двигается через CSS: ни картинок, ни библиотек, а при «меньше движения» стоит смирно.
 */
export type MascotPose = 'hello' | 'crown' | 'think' | 'joy' | 'stop' | 'peek';

const INK = '#1d4a5e';

const Eyes = ({ pose }: { pose: MascotPose }) => {
  if (pose === 'joy')
    return (
      <path
        d="M44 72c2-4 7-4 9 0M67 72c2-4 7-4 9 0"
        stroke={INK}
        strokeWidth="3.4"
        fill="none"
        strokeLinecap="round"
      />
    );
  const shift = pose === 'think' ? 2 : 0;
  return (
    <g className="mascot-blink">
      <ellipse cx={48.5 + shift} cy="71" rx="4.4" ry="5.4" fill={INK} />
      <ellipse cx={71.5 + shift} cy="71" rx="4.4" ry="5.4" fill={INK} />
      <circle cx={50 + shift} cy="69" r="1.6" fill="#fff" />
      <circle cx={73 + shift} cy="69" r="1.6" fill="#fff" />
    </g>
  );
};

const MOUTH: Record<MascotPose, string> = {
  hello: 'M52 81c4 6 12 6 16 0',
  crown: 'M51 80c5 7 13 7 18 0',
  think: 'M56 84c3-2 6-2 9 0',
  joy: 'M51 79c4 9 14 9 18 0Z',
  stop: 'M54 85c4-4 8-4 12 0',
  peek: 'M52 81c4 5 12 5 16 0',
};

const arm = (d: string, className?: string) => (
  <path
    d={d}
    stroke="#6db3dd"
    strokeWidth="6.5"
    fill="none"
    strokeLinecap="round"
    className={className}
  />
);

const ARMS: Record<MascotPose, ReactNode> = {
  hello: (
    <>
      {arm('M28 88c-6 3-9 7-10 12')}
      {arm('M92 84c8-4 11-11 12-19', 'mascot-wave')}
    </>
  ),
  crown: (
    <>
      {arm('M29 90c-7 0-10-3-12-8')}
      {arm('M91 90c7 0 10-3 12-8')}
    </>
  ),
  think: (
    <>
      {arm('M28 90c-5 4-7 8-7 12')}
      {arm('M91 94c4 1 2-7-10-7')}
    </>
  ),
  joy: (
    <>
      {arm('M29 82c-8-5-11-12-12-20')}
      {arm('M91 82c8-5 11-12 12-20')}
    </>
  ),
  stop: (
    <>
      {arm('M28 90c-5 4-7 8-7 12')}
      {arm('M91 88c8-1 12-6 13-14')}
    </>
  ),
  peek: null,
};

const EXTRA: Partial<Record<MascotPose, ReactNode>> = {
  crown: (
    <g>
      <path
        d="M40 33 36 13l13 9L60 6l11 16 13-9-4 20c-12-4-28-4-40 0Z"
        fill="#f6c25b"
        stroke="#dd9e2c"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="60" cy="25" r="3.4" fill="#e2606f" />
      <circle cx="46.500" cy="27.500" r="2.300" fill="#fff" />
      <circle cx="73.500" cy="27.500" r="2.300" fill="#fff" />
    </g>
  ),
  think: (
    <g fill="#6db3dd" opacity=".55">
      <circle cx="98" cy="42" r="4" />
      <circle cx="107" cy="31" r="6" />
    </g>
  ),
  joy: (
    <g fill="#e2606f">
      <path d="M102 36c-4-3-6-5-6-7a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 2-2 4-6 7Z" />
      <path
        d="M16 42c-3-2-5-4-5-6a2.500 2.500 0 0 1 5-1 2.500 2.500 0 0 1 5 1c0 2-2 4-5 6Z"
        opacity=".7"
      />
    </g>
  ),
  stop: <path d="M99 66h10l4 4v9l-4 4H99l-4-4v-9Z" fill="#e2606f" />,
};

/** Росток на макушке: сыворотка ведь растительная. Под короной его не видно. */
const Sprout = (
  <g>
    <path
      d="M60 24c0-6 1-10 4-14"
      stroke="#4f9f80"
      strokeWidth="3"
      fill="none"
      strokeLinecap="round"
    />
    <path d="M64 11c5-7 13-8 18-6-2 7-9 11-18 6Z" fill="#6fb698" />
    <path d="M62 15c-4-6-10-7-15-5 2 6 8 9 15 5Z" fill="#8cc9ad" />
  </g>
);

export function Mascot({
  pose = 'hello',
  className,
  label,
}: {
  pose?: MascotPose;
  className?: string;
  /** Без подписи рисунок считается украшением. */
  label?: string;
}) {
  return (
    <svg
      viewBox="0 0 120 124"
      className={clsx('mascot', className)}
      role={label ? 'img' : 'presentation'}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-testid="mascot"
      data-pose={pose}
    >
      {pose !== 'peek' && <ellipse cx="60" cy="118" rx="27" ry="4" fill="#000" opacity=".1" />}
      <g className="mascot-bob">
        {ARMS[pose]}
        {pose !== 'crown' && Sprout}
        <path d="M60 18c13 19 35 37 35 62a35 35 0 0 1-70 0c0-25 22-43 35-62Z" fill="#8ccbee" />
        <path
          d="M60 18c13 19 35 37 35 62a35 35 0 0 1-35 35c16-6 24-20 23-37-1-20-13-38-23-60Z"
          fill="#5ba6d4"
          opacity=".38"
        />
        <path
          d="M37 70c1-9 6-17 12-24"
          stroke="#fff"
          strokeWidth="5.500"
          fill="none"
          strokeLinecap="round"
          opacity=".75"
        />
        <Eyes pose={pose} />
        <path
          d={MOUTH[pose]}
          stroke={INK}
          strokeWidth="3.200"
          fill={pose === 'joy' ? '#e2606f' : 'none'}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <g fill="#f29aa6" opacity=".65">
          <ellipse cx="39" cy="82" rx="5" ry="3.200" />
          <ellipse cx="81" cy="82" rx="5" ry="3.200" />
        </g>
        {EXTRA[pose]}
      </g>
    </svg>
  );
}
