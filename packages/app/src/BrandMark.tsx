/** The Glimmark app mark (also in assets/logo/glimmark-mark.svg): a page with a glimmer for a corner, crossed by a marker swipe. */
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
      <path
        d="M160 84H280L376 180V404a24 24 0 0 1-24 24H160a24 24 0 0 1-24-24V108a24 24 0 0 1 24-24z"
        fill="#FBF9F4"
      />
      {size >= 40 && (
        <path
          d="M176 192h120M176 236h76"
          stroke="#CFC8BB"
          strokeWidth="22"
          strokeLinecap="round"
          fill="none"
        />
      )}
      <g transform="rotate(-4 256 334)">
        <path
          d="M104 380l34-92h272l-34 92z"
          fill="#FBDA83"
          stroke="#FBDA83"
          strokeWidth={size >= 40 ? 20 : 28}
          strokeLinejoin="round"
        />
        {size >= 40 && (
          <path
            d="M178 334h130"
            stroke="#292524"
            strokeWidth="22"
            strokeLinecap="round"
            fill="none"
          />
        )}
      </g>
      <path d="M354 62q0 48 48 48q-48 0-48 48q0-48-48-48q48 0 48-48z" fill="#F59E0B" />
    </svg>
  );
}
