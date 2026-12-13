import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Vector3 } from 'three';
import { layerRows, ROWS_PER_LAYER, SEATS_PER_ROW } from '../lib/hall';
import { embedUrl, watchPage, youtubeId } from '../lib/youtube';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';

interface Props {
  layers: { sectionId: number; name: string }[];
  taken: string[];
  selected: string[];
  max: number;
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
const SCREEN = new Vector3(0, 3.2, -2.2);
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

function Scene({ taken, selected, onToggle, trailerId, hideSeat }: Pick<Props, 'taken' | 'selected' | 'onToggle'> & { trailerId: string | null; hideSeat: string | null }) {
  const seats = useMemo(
    () => [0, 1, 2].flatMap((layer) => layerRows(layer).flatMap((row, r) => row.seats.map((name, i) => ({ name, layer, at: place(layer, r, i) })))),
    [],
  );
  const last = 3 * ROWS_PER_LAYER - 1;
  return (
    <>
      <color attach="background" args={['#23262b']} />
      <ambientLight intensity={0.9} />
      <directionalLight position={[4, 12, 10]} intensity={1.1} />
      <mesh position={[0, 3.2, -2.2]}>
        <boxGeometry args={[10, 4.2, 0.15]} />
        <meshStandardMaterial color="#f4f1ea" emissive="#d9d4c6" emissiveIntensity={0.6} />
      </mesh>
      {trailerId && (
        <Html transform position={[0, 3.2, -2.1]} scale={0.015625}>
          <iframe
            width={640}
            height={269}
            src={embedUrl(trailerId, { autoplay: true, mute: true })}
            title="Trailer on the screen"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            style={{ border: 0, background: '#191713' }}
          />
        </Html>
      )}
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
 * "View from my seat" looks at the screen from the chosen seat. "Immersive view" goes full screen and plays the trailer on the screen.
 */
export default function Hall3D(props: Props) {
  const ok = useMemo(webglWorks, []);
  const [immersive, setImmersive] = useState(false);
  const [fromSeat, setFromSeat] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const trailerId = props.trailerUrl ? youtubeId(props.trailerUrl) : null;
  const seat = props.selected[0] ?? null;
  const viewing = fromSeat && seat ? seat : null;
  const layerName = seat ? props.layers[Math.floor((seat.charCodeAt(0) - 65) / ROWS_PER_LAYER)]?.name : undefined;

  // Full screen when the immersive view opens; leaving full screen (Escape) leaves the view.
  useEffect(() => {
    if (!immersive) return;
    const box = boxRef.current;
    void box?.requestFullscreen?.().catch(() => undefined);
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

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" onClick={() => setFromSeat((v) => !v)} disabled={!seat && !fromSeat}>
        {viewing ? 'Back to the hall' : 'View from my seat'}
      </Button>
      {!immersive && (
        <Button variant="secondary" onClick={() => setImmersive(true)}>
          Immersive view
        </Button>
      )}
    </div>
  );

  const canvas = (
    <Canvas camera={{ position: [0, 9, 24], fov: 55 }}>
      <Scene taken={props.taken} selected={props.selected} onToggle={props.onToggle} trailerId={immersive ? trailerId : null} hideSeat={viewing} />
      <OrbitControls makeDefault maxPolarAngle={Math.PI / 2.1} />
      <Rig seat={viewing} />
    </Canvas>
  );

  const status = (
    <p className="text-sm text-ink-2">
      {props.selected.length} of {props.max} chosen{props.selected.length ? `: ${props.selected.join(', ')}` : ''}
      {layerName ? ` (${layerName})` : ''}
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

  if (immersive) {
    return (
      <div ref={boxRef} className="fixed inset-0 z-[60]" style={{ background: "#191713" }} data-testid="immersive">
        <div className="absolute inset-0">{canvas}</div>
        <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2 rounded-xl bg-card/90 p-2">
          {controls}
          <Button variant="quiet" onClick={() => setImmersive(false)}>
            Exit immersive view
          </Button>
        </div>
        <div className="absolute bottom-3 left-3 space-y-1 rounded-xl bg-card/90 px-3 py-2">
          {status}
          {trailerId ? (
            <p className="text-sm text-ink-2">
              Trailer playing on the screen (muted). Not showing?{' '}
              <a className="underline" href={watchPage(trailerId)} target="_blank" rel="noreferrer">Watch it on YouTube</a>.
            </p>
          ) : (
            <p className="text-sm text-ink-2">{props.trailerUrl ? 'This trailer link is not a YouTube address.' : 'This movie has no trailer link yet. An admin can add one with Edit.'}</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <Dialog title={`${props.title}: 3D view`} onClose={props.onClose} wide>
      <div ref={boxRef} className="space-y-3">
        {controls}
        <div className="h-[55vh] min-h-72 overflow-hidden rounded-xl ring-1 ring-line" data-testid="hall-3d">{canvas}</div>
        <p className="text-sm text-ink-2">
          Drag to look around, scroll to zoom, click any free seat to pick it. Standard seats are cream, Prime blue and Recliner gold. Picking a seat in another layer moves your booking to that layer.
        </p>
        {status}
      </div>
      <div className="mt-4 flex justify-end">
        <Button variant="quiet" onClick={props.onClose}>Done</Button>
      </div>
    </Dialog>
  );
}
