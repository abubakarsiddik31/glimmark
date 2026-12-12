/** The Glimmark app mark (also in assets/logo/glimmark-mark.svg): a page, a marker swipe, a glimmer. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      className="gm-brandmark"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect className="gm-brandmark-tile" width="512" height="512" rx="112" fill="#292524" />
      <g transform="translate(-16 0)">
        <path
          d="M140 88h160l84 84v236a16 16 0 0 1-16 16H140a16 16 0 0 1-16-16V104a16 16 0 0 1 16-16z"
          fill="#FBF9F4"
        />
        <path d="M300 88l84 84h-68a16 16 0 0 1-16-16z" fill="#E4DED2" />
        {size >= 40 && (
          <path
            d="M170 196h112M170 240h76"
            stroke="#CFC8BB"
            strokeWidth="22"
            strokeLinecap="round"
            fill="none"
          />
        )}
        <g transform="rotate(-4 256 330)">
          <path
            d="M92 388l40-96h300l-40 96z"
            fill="#FBDA83"
            stroke="#FBDA83"
            strokeWidth="20"
            strokeLinejoin="round"
          />
          <path
            d="M170 340h156"
            stroke="#292524"
            strokeWidth="22"
            strokeLinecap="round"
            fill="none"
          />
        </g>
        <path d="M424 226q0 38 38 38q-38 0-38 38q0-38-38-38q38 0 38-38z" fill="#F59E0B" />
      </g>
    </svg>
  );
}
