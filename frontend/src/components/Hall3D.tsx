import { Canvas, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useMemo, useState } from 'react';
import { layerRows, ROWS_PER_LAYER, SEATS_PER_ROW } from '../lib/hall';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';

interface Props {
  layers: { sectionId: number; name: string }[];
  sectionId: number;
  taken: string[];
  selected: string[];
  max: number;
  onToggle: (seat: string) => void;
  onClose: () => void;
  title: string;
}

const ROW_GAP = 1.15;
const RISE = 0.28;
const SEAT_GAP = 0.82;
const AISLE = 0.9;

/** Where a seat sits in the hall: rows run front to back and climb, with an aisle down the middle. */
function place(layer: number, rowInLayer: number, index: number) {
  const row = layer * ROWS_PER_LAYER + rowInLayer;
  const x = (index - (SEATS_PER_ROW - 1) / 2) * SEAT_GAP + (index >= SEATS_PER_ROW / 2 ? AISLE / 2 : -AISLE / 2);
  return { x, y: row * RISE + 0.35, z: row * ROW_GAP, row };
}

function webglWorks(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

function Seat({ name, at, state, onPick }: { name: string; at: { x: number; y: number; z: number }; state: 'free' | 'taken' | 'chosen' | 'other'; onPick: (seat: string) => void }) {
  const [hover, setHover] = useState(false);
  const clickable = state === 'free' || state === 'chosen';
  const colour = state === 'chosen' ? '#4f9d2a' : state === 'taken' ? '#4a4d52' : state === 'other' ? '#8f949c' : hover ? '#f88a3d' : '#e8e4da';
  return (
    <group
      position={[at.x, at.y, at.z]}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => { if (clickable) { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; } }}
      onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}
      onClick={(e: ThreeEvent<MouseEvent>) => { if (clickable) { e.stopPropagation(); onPick(name); } }}
    >
      <mesh position={[0, 0, 0]}>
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

function Scene({ layers, sectionId, taken, selected, onToggle }: Props) {
  const current = Math.max(0, layers.findIndex((l) => l.sectionId === sectionId));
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
      {/* The screen, with its light falling on the front rows. */}
      <mesh position={[0, 3.2, -2.2]}>
        <boxGeometry args={[10, 4.2, 0.15]} />
        <meshStandardMaterial color="#f4f1ea" emissive="#d9d4c6" emissiveIntensity={0.6} />
      </mesh>
      {/* The floor and the steps under the seats. */}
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
      {seats.map(({ name, layer, at }) => (
        <Seat key={name} name={name} at={at} onPick={onToggle} state={layer !== current ? 'other' : taken.includes(name) ? 'taken' : selected.includes(name) ? 'chosen' : 'free'} />
      ))}
    </>
  );
}

/** The hall in 3D. Only the layer being booked can be picked from; the other two are shown dimmed. */
export default function Hall3D(props: Props) {
  const ok = useMemo(webglWorks, []);
  return (
    <Dialog title={`${props.title}: 3D view`} onClose={props.onClose} wide>
      {ok ? (
        <>
          <div className="h-[55vh] min-h-72 overflow-hidden rounded-xl ring-1 ring-line" data-testid="hall-3d">
            <Canvas camera={{ position: [0, 9, 24], fov: 50 }}>
              <Scene {...props} />
              <OrbitControls target={[0, 3, 8]} maxPolarAngle={Math.PI / 2.1} minDistance={6} maxDistance={34} />
            </Canvas>
          </div>
          <p className="mt-3 text-sm text-ink-2">Drag to look around, scroll to zoom, click a seat in your layer to pick it. Seats in the other layers are shown dimmed.</p>
          <p className="mt-1 text-sm text-ink-2">{props.selected.length} of {props.max} chosen{props.selected.length ? `: ${props.selected.join(', ')}` : ''}</p>
        </>
      ) : (
        <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-danger">This device cannot draw the 3D view. The seat grid works the same way.</p>
      )}
      <div className="mt-4 flex justify-end">
        <Button variant="quiet" onClick={props.onClose}>Done</Button>
      </div>
    </Dialog>
  );
}
