import { Audio } from "@remotion/media";
import { AbsoluteFill, Img, Sequence, staticFile, useVideoConfig } from "remotion";
import {
  ACCENT,
  BG,
  Caption,
  FONT,
  INK,
  MUTED,
  Phone,
  Reveal,
  Ring,
  SceneFade,
  Shot,
  Title,
} from "./ui";

// Seconds of narration per scene, plus a short rest before the next one.
const VOICE = [4.83, 10.57, 5.98, 7.31, 5.97, 9.22, 4.64, 5.43];
const LINES = [
  "Do you read PDFs on more than one device, and lose your highlights between them?",
  "I did. I read on my PC, my Mac, a tablet, and my phone, and my highlights stayed on whichever device I used. So I built Glimmark.",
  "It's free, open source, and works on Windows, Mac, Android, and in your browser.",
  "Installing is simple. Open the Glimmark website, and the page picks the right download for your device. Run it, and you're ready.",
  "Add a PDF, select some text, and pick a color. You can add a note to any highlight, too.",
  "To sync, install a folder sync app like Google Drive for desktop, then choose one folder in it. Glimmark needs no account and no server.",
  "Now open the same PDF on your phone, and every highlight is already there.",
];
const FPS = 30;
const LENGTHS = VOICE.map((s) => Math.round((s + 0.7) * FPS));
const STARTS = LENGTHS.map((_, i) => LENGTHS.slice(0, i).reduce((a, b) => a + b, 0));
export const TOTAL_FRAMES = LENGTHS.reduce((a, b) => a + b, 0);

const Device: React.FC<{ label: string; kind: "pc" | "mac" | "tablet" | "phone" }> = ({
  label,
  kind,
}) => {
  const dims = { pc: [300, 190], mac: [300, 190], tablet: [230, 300], phone: [140, 280] }[kind];
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
      <div style={{ height: 300, display: "flex", alignItems: "flex-end" }}>
        <div
          style={{
            width: dims[0],
            height: dims[1],
            borderRadius: kind === "phone" ? 28 : 18,
            border: `8px solid ${INK}`,
            background: "#fff",
            padding: 18,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          {[0.9, 0.7, 0.8, 0.5].map((w, i) => (
            <div
              key={i}
              style={{ height: 10, width: `${w * 100}%`, borderRadius: 5, background: "#e7e2d6" }}
            />
          ))}
        </div>
      </div>
      <div style={{ fontFamily: FONT, fontSize: 40, color: INK, fontWeight: 600 }}>{label}</div>
    </div>
  );
};

const SceneDevices: React.FC = () => (
  <AbsoluteFill style={{ background: BG, alignItems: "center", justifyContent: "center" }}>
    <div style={{ position: "absolute", top: 90 }}>
      <Title size={84}>Lose your highlights between devices?</Title>
    </div>
    <div style={{ display: "flex", gap: 110, marginTop: 20, alignItems: "flex-end" }}>
      <Device label="PC" kind="pc" />
      <Device label="Mac" kind="mac" />
      <Device label="Tablet" kind="tablet" />
      <Device label="Phone" kind="phone" />
    </div>
  </AbsoluteFill>
);

const SceneStuck: React.FC = () => (
  <AbsoluteFill style={{ background: BG }}>
    <Shot src="shots/app-highlights.png" scale={0.62} x={-330} y={-70} />
    <div
      style={{
        position: "absolute",
        right: 180,
        top: 170,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 22,
      }}
    >
      <Phone src="shots/phone-empty.png" height={560} />
      <div style={{ fontFamily: FONT, fontSize: 36, color: MUTED }}>No marks here</div>
    </div>
  </AbsoluteFill>
);

const SceneIntro: React.FC = () => (
  <AbsoluteFill
    style={{ background: BG, alignItems: "center", justifyContent: "center", gap: 36 }}
  >
    <Img src={staticFile("mark.svg")} style={{ width: 190, height: 190 }} />
    <Title size={130}>Glimmark</Title>
    <div style={{ display: "flex", gap: 20, marginTop: 10 }}>
      {["Windows", "Mac", "Android", "Web"].map((t) => (
        <div
          key={t}
          style={{
            fontFamily: FONT,
            fontSize: 36,
            padding: "12px 28px",
            borderRadius: 999,
            border: `2px solid ${INK}`,
            color: INK,
          }}
        >
          {t}
        </div>
      ))}
    </div>
  </AbsoluteFill>
);

const SceneInstall: React.FC = () => (
  <AbsoluteFill style={{ background: BG }}>
    <Shot src="shots/site-hero.png" scale={0.68} y={-90} />
    <Reveal at={95}>
      <Shot src="shots/site-download.png" scale={0.68} y={-90}>
        <Ring left={120} top={671} width={331} height={66} from={120} />
      </Shot>
    </Reveal>
  </AbsoluteFill>
);

const SceneUse: React.FC = () => (
  <AbsoluteFill style={{ background: BG }}>
    <Shot src="shots/app-reader.png" scale={0.68} y={-90} />
    <Reveal at={40}>
      <Shot src="shots/app-selected.png" scale={0.68} y={-90} />
    </Reveal>
    <Reveal at={85}>
      <Shot src="shots/app-highlights.png" scale={0.68} y={-90} />
    </Reveal>
    <Reveal at={125}>
      <Shot src="shots/app-note.png" scale={0.68} y={-90} />
    </Reveal>
  </AbsoluteFill>
);

const SceneSync: React.FC = () => (
  <AbsoluteFill style={{ background: BG }}>
    <Shot src="shots/app-empty.png" scale={0.68} y={-90}>
      <Ring left={1452} top={144} width={202} height={66} from={170} />
    </Shot>
    <Sequence from={15} durationInFrames={150}>
      <div
        style={{
          position: "absolute",
          top: 60,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            fontFamily: FONT,
            fontSize: 44,
            fontWeight: 600,
            color: INK,
            background: "#fff",
            border: `3px solid ${ACCENT}`,
            borderRadius: 999,
            padding: "14px 36px",
          }}
        >
          First: install Google Drive for desktop (or Dropbox, OneDrive)
        </div>
      </div>
    </Sequence>
  </AbsoluteFill>
);

const SceneOnPhone: React.FC = () => (
  <AbsoluteFill style={{ background: BG, alignItems: "center", justifyContent: "center" }}>
    <div style={{ display: "flex", alignItems: "center", gap: 90, marginTop: -90 }}>
      <Phone src="shots/phone-reader.png" height={700} zoom={1.3} />
      <div style={{ width: 640 }}>
        <Title size={84}>Same marks.</Title>
        <div style={{ marginTop: 14 }}>
          <Title size={84} color={ACCENT}>
            Any device.
          </Title>
        </div>
      </div>
    </div>
  </AbsoluteFill>
);

const SceneOutro: React.FC = () => (
  <AbsoluteFill
    style={{ background: BG, alignItems: "center", justifyContent: "center", gap: 34 }}
  >
    <Img src={staticFile("mark.svg")} style={{ width: 150, height: 150 }} />
    <Title size={110}>Highlight anywhere.</Title>
    <Title size={110} color={ACCENT}>
      Pick up anywhere.
    </Title>
    <div style={{ fontFamily: FONT, fontSize: 44, color: MUTED, marginTop: 24 }}>
      Free and open source · abubakarsiddik31.github.io/glimmark
    </div>
  </AbsoluteFill>
);

const SCENES = [
  SceneDevices,
  SceneStuck,
  SceneIntro,
  SceneInstall,
  SceneUse,
  SceneSync,
  SceneOnPhone,
  SceneOutro,
];

export const Demo: React.FC = () => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: BG }}>
      {SCENES.map((Scene, i) => (
        <Sequence key={i} name={`Scene ${i + 1}`} from={STARTS[i]} durationInFrames={LENGTHS[i]}>
          <SceneFade durationInFrames={LENGTHS[i]}>
            <Scene />
            {i < LINES.length ? <Caption text={LINES[i]} /> : null}
          </SceneFade>
          <Sequence from={Math.round(0.25 * fps)}>
            <Audio src={staticFile(`audio/s${i + 1}.wav`)} />
          </Sequence>
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
