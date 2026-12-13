import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Vector3 } from 'three';
import { layerRows, ROWS_PER_LAYER, SEATS_PER_ROW } from '../lib/hall';
import { embedUrl, watchPage, youtubeId } from '../lib/youtube';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';

interface Props {
  layers: { sectionId: number; name: string }[];
  taken: string[];
  selected: string[];
  /** Clicking any free seat, in any layer. The page decides what that does to the booking. */
  onToggle: (seat: string) => void;
  onClose: () => void;
  title: string;
  /** The movie's YouTube address, played on the screen in the immersive view. */
  trailerUrl?: string | null;
}

const ROW_GAP = 1.15;
const RISE = 0.28;
const SEAT_GAP = 0.82;
const AISLE = 0.9;
/** The screen is 16:9, so a YouTube video fills it with no black bars. */
const SCREEN_W = 9.6;
const SCREEN_H = 5.4;
const SCREEN_Y = 3.6;
const SCREEN = new Vector3(0, SCREEN_Y, -2.2);
/** A tint for each layer, so the three kinds of seat can be told apart in the hall. */
const LAYER_COLOUR = ['#e8e4da', '#cfe0ea', '#ecd9b5'];

/** Where a seat sits in the hall: rows run front to back and climb, with an aisle down the middle. */
function place(layer: number, rowInLayer: number, index: number) {
  const row = layer * ROWS_PER_LAYER + rowInLayer;
  const x = (index - (SEATS_PER_ROW - 1) / 2) * SEAT_GAP + (index >= SEATS_PER_ROW / 2 ? AISLE / 2 : -AISLE / 2);
  return { x, y: row * RISE + 0.35, z: row * ROW_GAP };
}

/** The place of a seat by its name, such as F7. */
function seatPoint(name: string) {
  const row = name.charCodeAt(0) - 65;
  return place(Math.floor(row / ROWS_PER_LAYER), row % ROWS_PER_LAYER, Number(name.slice(1)) - 1);
}

function webglWorks(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function Seat({ name, at, layer, state, onPick }: { name: string; at: { x: number; y: number; z: number }; layer: number; state: 'free' | 'taken' | 'chosen'; onPick: (seat: string) => void }) {
  const [hover, setHover] = useState(false);
  const clickable = state !== 'taken';
  const colour = state === 'chosen' ? '#4f9d2a' : state === 'taken' ? '#4a4d52' : hover ? '#f88a3d' : LAYER_COLOUR[layer]!;
  return (
    <group
      position={[at.x, at.y, at.z]}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => { if (clickable) { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; } }}
      onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}
      onClick={(e: ThreeEvent<MouseEvent>) => { if (clickable) { e.stopPropagation(); onPick(name); } }}
    >
      <mesh>
        <boxGeometry args={[0.64, 0.3, 0.6]} />
        <meshStandardMaterial color={colour} />
      </mesh>
      <mesh position={[0, 0.3, 0.26]}>
        <boxGeometry args={[0.64, 0.5, 0.12]} />
        <meshStandardMaterial color={colour} />
      </mesh>
    </group>
  );
}

/**
 * Moves the camera. The overview orbits the hall; the seat view puts the camera at the chosen seat, looking at the
 * screen, where dragging turns your head (the orbit radius is tiny and the drag direction reversed).
 */
function Rig({ seat }: { seat: string | null }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as {
    target: Vector3;
    update: () => void;
    minDistance: number;
    maxDistance: number;
    enablePan: boolean;
    enableZoom: boolean;
    rotateSpeed: number;
  } | null;
  useEffect(() => {
    if (!controls) return;
    if (seat) {
      const p = seatPoint(seat);
      const eye = new Vector3(p.x, p.y + 0.8, p.z + 0.05);
      camera.position.copy(eye);
      controls.target.copy(eye).add(SCREEN.clone().sub(eye).normalize().multiplyScalar(0.1));
      controls.minDistance = 0.1;
      controls.maxDistance = 0.1;
      controls.enablePan = false;
      controls.enableZoom = false;
      controls.rotateSpeed = -0.4;
    } else {
      controls.minDistance = 6;
      controls.maxDistance = 34;
      controls.enablePan = true;
      controls.enableZoom = true;
      controls.rotateSpeed = 1;
      camera.position.set(0, 9, 24);
      controls.target.set(0, 3, 8);
    }
    controls.update();
  }, [seat, camera, controls]);
  return null;
}

const VIDEO_W = 640;
const VIDEO_H = 360;
/** The four corners of the screen's front face, clockwise from the top left. */
const SCREEN_CORNERS = [
  new Vector3(-SCREEN_W / 2, SCREEN_Y + SCREEN_H / 2, -2.12),
  new Vector3(SCREEN_W / 2, SCREEN_Y + SCREEN_H / 2, -2.12),
  new Vector3(SCREEN_W / 2, SCREEN_Y - SCREEN_H / 2, -2.12),
  new Vector3(-SCREEN_W / 2, SCREEN_Y - SCREEN_H / 2, -2.12),
];

/** The CSS matrix3d that stretches a VIDEO_W x VIDEO_H box onto four points on the page (a homography, solved by elimination). */
function homography(dst: { x: number; y: number }[]): string {
  const src = [[0, 0], [VIDEO_W, 0], [VIDEO_W, VIDEO_H], [0, VIDEO_H]] as const;
  const a: number[][] = [];
  src.forEach(([x, y], i) => {
    const { x: u, y: v } = dst[i]!;
    a.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    a.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  for (let c = 0; c < 8; c += 1) {
    let pivot = c;
    for (let r = c + 1; r < 8; r += 1) if (Math.abs(a[r]![c]!) > Math.abs(a[pivot]![c]!)) pivot = r;
    [a[c], a[pivot]] = [a[pivot]!, a[c]!];
    const d = a[c]![c]!;
    if (Math.abs(d) < 1e-9) return 'none';
    for (let k = c; k < 9; k += 1) a[c]![k]! /= d;
    for (let r = 0; r < 8; r += 1) {
      if (r === c) continue;
      const f = a[r]![c]!;
      for (let k = c; k < 9; k += 1) a[r]![k]! -= f * a[c]![k]!;
    }
  }
  const [h11, h12, h13, h21, h22, h23, h31, h32] = a.map((row) => row[8]!) as [number, number, number, number, number, number, number, number];
  return `matrix3d(${h11},${h21},0,${h31},${h12},${h22},0,${h32},0,0,1,0,${h13},${h23},0,1)`;
}

/**
 * Keeps a page element (the video) glued to the 3D screen: every frame the screen's corners are projected onto the
 * page and the element is stretched onto them. Hidden when the screen is behind the camera.
 */
function ScreenVideo({ target }: { target: RefObject<HTMLDivElement | null> }) {
  useFrame(({ camera, gl }) => {
    const el = target.current;
    if (!el) return;
    const w = gl.domElement.clientWidth;
    const h = gl.domElement.clientHeight;
    const points = SCREEN_CORNERS.map((c) => {
      const inCamera = c.clone().applyMatrix4(camera.matrixWorldInverse);
      const p = c.clone().project(camera);
      return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h, visible: inCamera.z < -0.2 };
    });
    if (points.some((p) => !p.visible)) {
      el.style.visibility = 'hidden';
      return;
    }
    el.style.visibility = 'visible';
    el.style.transform = homography(points);
  });
  return null;
}

const WALL = '#2b2e35';
const WARM = '#ffb45e';

function Glow({ position, size, colour = WARM, intensity = 1.6 }: { position: [number, number, number]; size: [number, number, number]; colour?: string; intensity?: number }) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={colour} emissive={colour} emissiveIntensity={intensity} />
    </mesh>
  );
}

/**
 * The room around the seats: walls with wood slats and warm wall lights, wine curtains and a warm light frame around the
 * screen, step lights down the aisle, and (only from a seat, so the overview stays open) a ceiling with light strips and a back wall.
 */
function Decor({ closed }: { closed: boolean }) {
  const rows = Array.from({ length: 3 * ROWS_PER_LAYER }, (_, i) => i);
  const sideZ = Array.from({ length: 6 }, (_, i) => 1 + i * 4);
  return (
    <>
      {/* The wall behind the screen, a black frame, and a warm light frame. */}
      <mesh position={[0, 5, -2.45]}>
        <boxGeometry args={[18, 11, 0.2]} />
        <meshStandardMaterial color={WALL} />
      </mesh>
      <mesh position={[0, SCREEN_Y, -2.3]}>
        <boxGeometry args={[SCREEN_W + 0.7, SCREEN_H + 0.7, 0.1]} />
        <meshStandardMaterial color="#0d0e10" />
      </mesh>
      <Glow position={[0, SCREEN_Y + (SCREEN_H + 0.7) / 2 + 0.08, -2.12]} size={[SCREEN_W + 0.9, 0.1, 0.08]} />
      <Glow position={[0, SCREEN_Y - (SCREEN_H + 0.7) / 2 - 0.08, -2.12]} size={[SCREEN_W + 0.9, 0.1, 0.08]} />
      <Glow position={[-(SCREEN_W + 0.7) / 2 - 0.08, SCREEN_Y, -2.12]} size={[0.1, SCREEN_H + 0.9, 0.08]} />
      <Glow position={[(SCREEN_W + 0.7) / 2 + 0.08, SCREEN_Y, -2.12]} size={[0.1, SCREEN_H + 0.9, 0.08]} />
      <pointLight position={[0, SCREEN_Y, -0.5]} intensity={14} distance={12} color={WARM} />
      <pointLight position={[-6.2, 4, 0]} intensity={8} distance={9} color="#ff9d6b" />
      <pointLight position={[6.2, 4, 0]} intensity={8} distance={9} color="#ff9d6b" />
      {/* Curtains either side of the screen. */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 6.6, 4.2, -2]}>
            <boxGeometry args={[1.6, 8.4, 0.5]} />
            <meshStandardMaterial color="#5a1f2b" />
          </mesh>
          {[-0.5, 0, 0.5].map((dx) => (
            <mesh key={dx} position={[side * 6.6 + dx, 4.2, -1.72]}>
              <boxGeometry args={[0.14, 8.4, 0.08]} />
              <meshStandardMaterial color="#44161f" />
            </mesh>
          ))}
        </group>
      ))}
      {/* Side walls: slatted panels with a warm wall light between each pair. */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 8, 5, 9]}>
            <boxGeometry args={[0.2, 10, 26]} />
            <meshStandardMaterial color={WALL} />
          </mesh>
          {sideZ.map((z) => (
            <group key={z}>
              <mesh position={[side * 7.8, 3.6, z + 1.2]}>
                <boxGeometry args={[0.12, 5, 2.4]} />
                <meshStandardMaterial color="#6b4a2f" />
              </mesh>
              <Glow position={[side * 7.7, 3.2, z - 0.8]} size={[0.14, 1.1, 0.14]} intensity={2.2} />
            </group>
          ))}
          <Glow position={[side * 7.7, 0.9, 9]} size={[0.06, 0.06, 24]} colour="#ffd9a3" intensity={1.2} />
        </group>
      ))}
      {/* Step lights down the aisle. */}
      {rows.map((row) =>
        [-1, 1].map((side) => <Glow key={`${row}${side}`} position={[side * (AISLE / 2 + 0.02), row * RISE + 0.16, row * ROW_GAP - 0.5]} size={[0.06, 0.05, 0.9]} colour="#ffd9a3" intensity={1.8} />),
      )}
      {closed && (
        <>
          <mesh position={[0, 9.5, 9]}>
            <boxGeometry args={[16, 0.2, 26]} />
            <meshStandardMaterial color="#1b1d22" />
          </mesh>
          {[-4, 0, 4].map((x) => (
            <Glow key={x} position={[x, 9.3, 9]} size={[0.14, 0.05, 22]} colour="#ffd9a3" intensity={0.9} />
          ))}
          <mesh position={[0, 5, 22]}>
            <boxGeometry args={[16, 10, 0.2]} />
            <meshStandardMaterial color={WALL} />
          </mesh>
          <Glow position={[-6.5, 8.2, 21.8]} size={[1.2, 0.4, 0.05]} colour="#3ddc84" intensity={1.5} />
          <Glow position={[6.5, 8.2, 21.8]} size={[1.2, 0.4, 0.05]} colour="#3ddc84" intensity={1.5} />
        </>
      )}
    </>
  );
}

function Scene({ taken, selected, onToggle, hideSeat }: Pick<Props, 'taken' | 'selected' | 'onToggle'> & { hideSeat: string | null }) {
  const seats = useMemo(
    () => [0, 1, 2].flatMap((layer) => layerRows(layer).flatMap((row, r) => row.seats.map((name, i) => ({ name, layer, at: place(layer, r, i) })))),
    [],
  );
  const last = 3 * ROWS_PER_LAYER - 1;
  return (
    <>
      <color attach="background" args={['#14161a']} />
      <fog attach="fog" args={['#14161a', 38, 80]} />
      <ambientLight intensity={0.7} />
      <directionalLight position={[4, 12, 10]} intensity={0.8} />
      <Decor closed={hideSeat !== null} />
      <mesh position={[0, SCREEN_Y, -2.2]}>
        <boxGeometry args={[SCREEN_W, SCREEN_H, 0.15]} />
        <meshStandardMaterial color="#f4f1ea" emissive="#d9d4c6" emissiveIntensity={0.6} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 8]}>
        <planeGeometry args={[16, 26]} />
        <meshStandardMaterial color="#34383f" />
      </mesh>
      {Array.from({ length: last + 1 }, (_, row) => (
        <mesh key={row} position={[0, (row * RISE) / 2 + 0.05, row * ROW_GAP]}>
          <boxGeometry args={[SEATS_PER_ROW * SEAT_GAP + 2, row * RISE + 0.1, ROW_GAP]} />
          <meshStandardMaterial color={row % 2 ? '#3d424a' : '#444a52'} />
        </mesh>
      ))}
      {seats
        .filter(({ name }) => name !== hideSeat)
        .map(({ name, layer, at }) => (
          <Seat key={name} name={name} at={at} layer={layer} onPick={onToggle} state={taken.includes(name) ? 'taken' : selected.includes(name) ? 'chosen' : 'free'} />
        ))}
    </>
  );
}

/**
 * The hall in 3D. Any free seat in any layer can be picked (the page switches the booking to that layer).
 * "View from my seat" looks at the screen from the chosen seat. "Immersive view" goes full screen.
 *
 * The 3D stage (canvas and trailer player) lives in one element on the page body and is moved and resized to sit over
 * a placeholder in the dialog, or to fill the screen. Because it is never re-created, the trailer keeps playing
 * from the same moment when you go in and out of the immersive view.
 */
export default function Hall3D(props: Props) {
  const ok = useMemo(webglWorks, []);
  const [immersive, setImmersive] = useState(false);
  const [fromSeat, setFromSeat] = useState(false);
  const [muted, setMuted] = useState(true);
  const stageRef = useRef<HTMLDivElement>(null);
  const placeholderRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<HTMLIFrameElement>(null);
  const trailerId = props.trailerUrl ? youtubeId(props.trailerUrl) : null;
  const [pickedSeat, setPickedSeat] = useState<string | null>(null);
  const sortedSeats = [...props.selected].sort((a, b) => a.charCodeAt(0) - b.charCodeAt(0) || Number(a.slice(1)) - Number(b.slice(1)));
  // The seat to look from: the one picked in the list, or else the first chosen seat.
  const seat = pickedSeat && props.selected.includes(pickedSeat) ? pickedSeat : (sortedSeats[0] ?? null);
  const viewing = fromSeat && seat ? seat : null;

  // The stage follows its placeholder in the dialog (also while the dialog moves or scrolls), or fills the screen.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let frame = 0;
    const follow = () => {
      if (immersive) {
        Object.assign(stage.style, { left: '0px', top: '0px', width: '100vw', height: '100vh', visibility: 'visible' });
      } else {
        const r = placeholderRef.current?.getBoundingClientRect();
        if (r && r.width > 0) Object.assign(stage.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, visibility: 'visible' });
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [immersive, ok]);

  // Full screen when the immersive view opens; leaving full screen (Escape) goes back to the dialog.
  useEffect(() => {
    if (!immersive) return;
    void stageRef.current?.requestFullscreen?.().catch(() => undefined);
    const onChange = () => { if (!document.fullscreenElement) setImmersive(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setImmersive(false); };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('keydown', onKey);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, [immersive]);

  /** Mute or unmute the trailer by messaging the player (it is loaded with the JS API switched on). */
  function toggleSound() {
    const next = !muted;
    const send = (func: string) => playerRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args: [] }), '*');
    send(next ? 'mute' : 'unMute');
    if (!next) send('playVideo');
    setMuted(next);
  }

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      {sortedSeats.length > 1 && (
        <label className="flex items-center gap-2 text-sm">
          <span className="text-ink-2">Seat</span>
          <select aria-label="Seat to view from" value={seat ?? ''} onChange={(e) => setPickedSeat(e.target.value)} className="rounded-xl bg-card px-3 py-2 text-sm ring-1 ring-line">
            {sortedSeats.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
      )}
      <Button variant="secondary" onClick={() => setFromSeat((v) => !v)} disabled={!seat && !fromSeat}>
        {viewing ? 'Back to the hall' : 'View from my seat'}
      </Button>
      {trailerId && (
        <Button variant="secondary" onClick={toggleSound}>
          {muted ? 'Unmute' : 'Mute'}
        </Button>
      )}
      {!immersive && (
        <Button variant="secondary" onClick={() => setImmersive(true)}>
          Immersive view
        </Button>
      )}
    </div>
  );

  const status = (
    <p className="text-sm text-ink-2">
      {props.selected.length} seat{props.selected.length === 1 ? '' : 's'} chosen{props.selected.length ? `: ${sortedSeats.join(', ')}` : ''}
    </p>
  );

  if (!ok) {
    return (
      <Dialog title={`${props.title}: 3D view`} onClose={props.onClose} wide>
        <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-danger">This device cannot draw the 3D view. The seat grid works the same way.</p>
        <div className="mt-4 flex justify-end">
          <Button variant="quiet" onClick={props.onClose}>Done</Button>
        </div>
      </Dialog>
    );
  }

  const stage = (
    <div ref={stageRef} data-testid={immersive ? 'immersive' : 'hall-3d'} className={immersive ? '' : 'overflow-hidden rounded-xl ring-1 ring-line'} style={{ position: 'fixed', zIndex: 70, background: '#14161a', visibility: 'hidden' }}>
      <div className="absolute inset-0">
        <Canvas camera={{ position: [0, 9, 24], fov: 55 }}>
          <Scene taken={props.taken} selected={props.selected} onToggle={props.onToggle} hideSeat={viewing} />
          <OrbitControls makeDefault maxPolarAngle={Math.PI / 2.1} />
          <Rig seat={viewing} />
          {trailerId && <ScreenVideo target={videoRef} />}
        </Canvas>
      </div>
      {trailerId && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div ref={videoRef} style={{ position: 'absolute', left: 0, top: 0, width: VIDEO_W, height: VIDEO_H, transformOrigin: '0 0', visibility: 'hidden', pointerEvents: 'auto' }}>
            <iframe
              ref={playerRef}
              width={VIDEO_W}
              height={VIDEO_H}
              src={embedUrl(trailerId, { autoplay: true, mute: true, api: true })}
              title="Trailer on the screen"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              referrerPolicy="strict-origin-when-cross-origin"
              style={{ border: 0, background: '#191713' }}
            />
          </div>
        </div>
      )}
      {immersive && (
        <>
          <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2 rounded-xl bg-card/90 p-2">
            {controls}
            <Button variant="quiet" onClick={() => setImmersive(false)}>
              Exit immersive view
            </Button>
          </div>
          <div className="absolute bottom-3 left-3 rounded-xl bg-card/90 px-3 py-2">{status}</div>
        </>
      )}
    </div>
  );

  return (
    <>
      {createPortal(stage, document.body)}
      <Dialog title={`${props.title}: 3D view`} onClose={() => (immersive ? setImmersive(false) : props.onClose())} wide>
        <div className="space-y-3">
          {controls}
          <div ref={placeholderRef} className="h-[55vh] min-h-72" />
          <p className="text-sm text-ink-2">
            Drag to look around, scroll to zoom, click any free seat to pick it. One booking can mix layers. Standard seats are cream, Prime blue and Recliner gold.
          </p>
          {trailerId ? (
            <p className="text-sm text-ink-2">
              The trailer plays on the screen, muted until you press Unmute. Not showing?{' '}
              <a className="underline" href={watchPage(trailerId)} target="_blank" rel="noreferrer">Watch it on YouTube</a>.
            </p>
          ) : (
            <p className="text-sm text-ink-2">{props.trailerUrl ? 'This trailer link is not a YouTube address.' : 'This movie has no trailer link yet. An admin can add one with Edit.'}</p>
          )}
          {status}
        </div>
        <div className="mt-4 flex justify-end">
          <Button variant="quiet" onClick={props.onClose}>Done</Button>
        </div>
      </Dialog>
    </>
  );
}
