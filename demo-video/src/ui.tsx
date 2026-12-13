import type { ReactNode } from "react";
import { Easing, Img, interpolate, staticFile, useCurrentFrame } from "remotion";

export const INK = "#1c1917";
export const MUTED = "#57534e";
export const BG = "#fbf9f4";
export const ACCENT = "#b45309";
export const FONT = 'system-ui, "Segoe UI", Inter, Helvetica, Arial, sans-serif';

/** A calm fade in and out; nothing else moves in or out of a scene. */
export const SceneFade: React.FC<{ durationInFrames: number; children: ReactNode }> = ({
  durationInFrames,
  children,
}) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(
    frame,
    [0, 10, durationInFrames - 10, durationInFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  return <div style={{ position: "absolute", inset: 0, opacity }}>{children}</div>;
};

/** The spoken line, shown as a caption so the video also works with the sound off. */
export const Caption: React.FC<{ text: string }> = ({ text }) => (
  <div
    style={{
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 56,
      display: "flex",
      justifyContent: "center",
    }}
  >
    <div
      style={{
        maxWidth: 1400,
        padding: "18px 34px",
        borderRadius: 18,
        background: "rgba(28,25,23,0.9)",
        color: "#fbf9f4",
        fontFamily: FONT,
        fontSize: 40,
        lineHeight: 1.3,
        textAlign: "center",
      }}
    >
      {text}
    </div>
  </div>
);

/** A screenshot at its own 1920x1080 coordinates, scaled to fit, so overlays can use source pixels. */
export const Shot: React.FC<{
  src: string;
  scale?: number;
  x?: number;
  y?: number;
  children?: ReactNode;
}> = ({ src, scale = 0.78, x = 0, y = -30, children }) => (
  <div
    style={{
      position: "absolute",
      left: "50%",
      top: "50%",
      width: 1920,
      height: 1080,
      marginLeft: -960 + x,
      marginTop: -540 + y,
      scale: String(scale),
      borderRadius: 22,
      overflow: "hidden",
      boxShadow: "0 40px 120px rgba(28,25,23,0.28), 0 0 0 2px rgba(28,25,23,0.08)",
      background: "#fff",
    }}
  >
    <Img src={staticFile(src)} style={{ width: 1920, height: 1080, display: "block" }} />
    {children}
  </div>
);

/** A ring that draws attention to something, from one frame on. */
export const Ring: React.FC<{
  left: number;
  top: number;
  width: number;
  height: number;
  from: number;
}> = ({ left, top, width, height, from }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [from, from + 10], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (
    <div
      style={{
        position: "absolute",
        left: left - 12,
        top: top - 12,
        width: width + 24,
        height: height + 24,
        borderRadius: 20,
        border: `6px solid ${ACCENT}`,
        boxShadow: "0 0 0 8px rgba(180,83,9,0.18)",
        opacity,
      }}
    />
  );
};

/** Fades a layer in over the one beneath it at a given frame. */
export const Reveal: React.FC<{ at: number; children: ReactNode }> = ({ at, children }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [at, at + 12], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });
  return <div style={{ position: "absolute", inset: 0, opacity }}>{children}</div>;
};

export const Phone: React.FC<{ src: string; height?: number; zoom?: number }> = ({
  src,
  height = 760,
  zoom = 1,
}) => {
  const width = Math.round((height * 390) / 844);
  return (
    <div
      style={{
        width: width + 28,
        height: height + 28,
        borderRadius: 64,
        background: "#1c1917",
        padding: 14,
        boxShadow: "0 40px 100px rgba(28,25,23,0.35)",
      }}
    >
      <div style={{ width, height, borderRadius: 50, overflow: "hidden", background: "#fff" }}>
        <Img
          src={staticFile(src)}
          style={{ width: width * zoom, height: "auto", display: "block" }}
        />
      </div>
    </div>
  );
};

export const Title: React.FC<{ children: ReactNode; size?: number; color?: string }> = ({
  children,
  size = 96,
  color = INK,
}) => (
  <div
    style={{
      fontFamily: FONT,
      fontSize: size,
      fontWeight: 650,
      color,
      letterSpacing: -2,
      lineHeight: 1.08,
    }}
  >
    {children}
  </div>
);
