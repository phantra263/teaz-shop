import { scapeItems } from "../lib/aquariumScape";
import type { PlacedScapeItem, ScapeItemKind, ScapePose } from "../lib/aquariumScape";
import { useEffect, useRef, useState } from "react";
import type { DragEvent, PointerEvent } from "react";
import { Fish, Maximize, Minimize, Pause, Play, Sparkles, ZoomIn, ZoomOut } from "lucide-react";
import { Link } from "react-router-dom";
import { drawCatalogFish, mountAquarium } from "../lib/aquarium";
import type { AquariumPlant, PlantKind } from "../lib/aquarium";
import { aquariumQuality, mountAquarium3D } from "../lib/aquarium3d";
import { isShrimp } from "../lib/aquariumShrimp";
import type { AquariumFood, AquariumHealth, AquariumColor, QualityChoice, TankAngle } from "../lib/aquarium3d";
import { aquariumSizeCm, fishKinds, fishSpecies } from "../lib/fishSpecies";
import type { FishCounts, FishKind } from "../lib/fishSpecies";
import "./aquarium.css";

const scapeStorageKey = "teaz-aquascape-builder-v1";
type BuilderKind = ScapeItemKind | FishKind;
type FishPosition = [number, number, number];
const fishPositionKey = "teaz-aquarium-fish-positions-v1";
const scapeDragType = "application/x-teaz-scape-item";
function isScapeKind(value: string): value is ScapeItemKind {
  return Object.hasOwn(scapeItems, value);
}
function isBuilderKind(value: string): value is BuilderKind {
  return isScapeKind(value) || fishKinds.includes(value as FishKind);
}
function restoreScape(): PlacedScapeItem[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(scapeStorageKey) ?? "[]");
    if (!Array.isArray(stored)) return [];
    const vector = (value: unknown) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
    return stored.filter(item => item && typeof item.id === "string" && typeof item.kind === "string"
      && isScapeKind(item.kind) && vector(item.position) && vector(item.normal) && Number.isFinite(item.rotation)
      && item.scale >= .5 && item.scale <= 2);
  } catch { return []; }
}

const plantNames = { fern: "Dương xỉ", anubias: "Ráy xanh", red: "Cây lá đỏ" };
const plantTypes = Object.keys(plantNames) as PlantKind[];
const storageKey = "teaz-aquarium-v1";
const maxZoom = 2.5;
const angles: [TankAngle, string][] = [["front", "Trước"], ["side", "Bên"], ["back", "Sau"], ["top", "Trên"]];
const initialTank = {
  counts: Object.fromEntries(fishKinds.map(kind => [kind, fishSpecies[kind].initial])) as FishCounts,
  plants: [
    { id: "fern-start", kind: "fern", x: .18, depth: .69 },
    { id: "anubias-start", kind: "anubias", x: .82, depth: .46 },
    { id: "red-start", kind: "red", x: .69, depth: .61 },
  ] as AquariumPlant[],
};
const limit = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

function restoreTank() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as typeof initialTank | null;
    if (!saved || !Array.isArray(saved.plants) || !saved.counts) return initialTank;
    return {
      counts: Object.fromEntries(fishKinds.map(kind => [
        kind, Number.isInteger(saved.counts[kind])
          ? limit(saved.counts[kind], 0, fishSpecies[kind].max)
          : initialTank.counts[kind],
      ])) as FishCounts,
      plants: saved.plants.filter(plant => plant && typeof plant.id === "string" &&
        plantTypes.includes(plant.kind) && Number.isFinite(plant.x) && Number.isFinite(plant.depth))
        .slice(0, 15).map(plant => ({ ...plant, x: limit(plant.x, .06, .94), depth: limit(plant.depth, 0, 1) })),
    };
  } catch {
    return initialTank;
  }
}

function CatalogIllustration({ kind, name }: { kind: FishKind; name: string }) {
  const preview = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const target = preview.current;
    if (!target) return;
    let active = true;
    let requested = false;
    const observer = new IntersectionObserver(entries => {
      if (requested || !entries.some(entry => entry.isIntersecting)) return;
      requested = true;
      observer.disconnect();
      void import("../lib/aquariumPortrait").then(({ fishCatalogPortrait }) => fishCatalogPortrait(kind))
        .then(image => {
          if (!active) return;
          const context = target.getContext("2d");
          context?.clearRect(0, 0, target.width, target.height);
          context?.drawImage(image, 0, 0, target.width, target.height);
        }).catch(() => { if (active) drawCatalogFish(target, kind); });
    }, { rootMargin: "140px" });
    observer.observe(target);
    return () => { active = false; observer.disconnect(); };
  }, [kind]);
  return <canvas ref={preview} width={280} height={120} className="aquarium-species-preview" role="img" aria-label={`Mẫu 3D ${name}`} />;
}

export default function AquariumPage() {
  useEffect(() => {
    const work = new AbortController();
    void import("../lib/aquariumPortrait").then(({ warmFishCatalog }) => {
      if (!work.signal.aborted) warmFishCatalog(work.signal);
    });
    return () => work.abort();
  }, []);
  const tank = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mountAquarium>>(null);
  const scene3D = useRef<ReturnType<typeof mountAquarium3D>>(null);
  const [mode, setMode] = useState<"3d" | "2d">("3d");
  const [graphicsError, setGraphicsError] = useState(false);
  const [paused, setPaused] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [fullscreen, setFullscreen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [foodMode, setFoodMode] = useState<AquariumFood | null>(null);
  const [health, setHealth] = useState<AquariumHealth>({});
  const zoomLimit = mode === "3d" ? 10 : maxZoom;
  const [zoom, setZoom] = useState(1);
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  const [quality, setQuality] = useState<QualityChoice>("ultra");
  const [color, setColor] = useState<AquariumColor>("natural");
  const [catalogFilter, setCatalogFilter] = useState<"all" | "stocked">("all");
  const [placed, setPlaced] = useState(restoreScape);
  const [selectedScape, setSelectedScape] = useState<string | null>(null);
  const [placing, setPlacing] = useState<BuilderKind | null>(null);
  const [thumbnails, setThumbnails] = useState<Partial<Record<ScapeItemKind, string>>>({});
  const moveScape = useRef<{ id: string; kind: ScapeItemKind; pose: ScapePose | null } | null>(null);
  const draggedCard = useRef<BuilderKind | null>(null);
  const scapeSelection = placed.find(item => item.id === selectedScape);
  const [builderTab, setBuilderTab] = useState<"fish" | "plants" | "hardscape">("fish");
  const [selectedFish, setSelectedFish] = useState<{ id: string; kind: FishKind; position: FishPosition } | null>(null);
  const fishMove = useRef<{ id: string; kind: FishKind; position: FishPosition } | null>(null);
  const positionsRestored = useRef<ReturnType<typeof mountAquarium3D>>(null);
  const [layout, setLayout] = useState(restoreTank);
  const gesture3D = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    document.title = "Ngắm cá | TeaZ";
    window.scrollTo(0, 0);
    const update = () => setFullscreen(document.fullscreenElement === tank.current);
    document.addEventListener("fullscreenchange", update);
    return () => {
      document.removeEventListener("fullscreenchange", update);
    };
  }, []);

  useEffect(() => {
    if (!canvas.current) return;
    const fallback = () => { setGraphicsError(true); setMode("2d"); };
    if (mode === "3d") {
      scene3D.current = mountAquarium3D(canvas.current, fallback);
      if (!scene3D.current) fallback();
    } else {
      scene.current = mountAquarium(canvas.current);
    }
    return () => {
      scene.current?.dispose();
      scene3D.current?.dispose();
      scene.current = null;
      scene3D.current = null;
      gesture3D.current = null;
    };
  }, [mode]);
  useEffect(() => { (scene3D.current ?? scene.current)?.setPaused(paused); }, [paused, mode]);
  useEffect(() => {
    scene3D.current?.setPlacedScape(placed, selectedScape);
  }, [placed, selectedScape, mode]);
  useEffect(() => { scene3D.current?.selectFish(selectedFish?.id ?? null); }, [selectedFish, mode]);
  useEffect(() => {
    try { localStorage.setItem(scapeStorageKey, JSON.stringify(placed)); } catch { /* Storage may be disabled. */ }
  }, [placed]);
  useEffect(() => {
    if (mode !== "3d" || Object.keys(thumbnails).length) return;
    let active = true;
    const frame = requestAnimationFrame(() => {
      const aquarium = scene3D.current;
      if (!aquarium) return;
      void aquarium.scapeThumbnails().then(pictures => {
        if (active) setThumbnails(pictures);
      }).catch(error => console.warn("Aquascape thumbnails unavailable", error));
    });
    return () => { active = false; cancelAnimationFrame(frame); };
  }, [mode, thumbnails]);
  useEffect(() => {
    if (!placing && !foodMode) return;
    function cancel(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setPlacing(null);
        setFoodMode(null);
        clearGhost();
      }
    }
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [placing, foodMode]);
  useEffect(() => {
    const aquarium = scene3D.current;
    aquarium?.onHealth(setHealth);
    return () => aquarium?.onHealth(null);
  }, [mode]);
  useEffect(() => { scene3D.current?.setZoom(zoom); }, [zoom, mode]);
  useEffect(() => { scene3D.current?.setGraphics(quality, color); }, [quality, color, mode]);
  useEffect(() => {
    const element = tank.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if (!(event.target instanceof HTMLCanvasElement) || (mode === "2d" && !event.ctrlKey)) return;
      event.preventDefault();
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientHeight : 1);
      const factor = Math.exp(-pixels * .0018);
      const aquarium = scene3D.current;
      if (mode === "3d" && aquarium) {
        const point = canvasPoint(event.target, event.clientX, event.clientY);
        setZoom(aquarium.zoomAt(...point, factor, zoomLimit));
      } else {
        setZoom(value => limit(value * factor, 1, zoomLimit));
      }
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [mode, zoomLimit]);
  useEffect(() => {
    const aquarium = scene3D.current;
    (aquarium ?? scene.current)?.setFish(layout.counts);
    if (aquarium && positionsRestored.current !== aquarium) {
      positionsRestored.current = aquarium;
      try { aquarium.restoreFishPositions(JSON.parse(localStorage.getItem(fishPositionKey) ?? "{}") ?? {}); } catch { /* Invalid save. */ }
    }
  }, [layout.counts, mode]);
  useEffect(() => {
    function saveFish() {
      const positions = scene3D.current?.fishPositions();
      if (positions) try { localStorage.setItem(fishPositionKey, JSON.stringify(positions)); } catch { /* Storage may be disabled. */ }
    }
    window.addEventListener("pagehide", saveFish);
    const timer = window.setInterval(saveFish, 2500);
    return () => { window.removeEventListener("pagehide", saveFish); window.clearInterval(timer); };
  }, []);
  useEffect(() => { scene3D.current?.setPlants(layout.plants, null); }, [layout.plants, mode]);
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(layout)); } catch { /* The current layout remains usable. */ }
  }, [layout]);
  useEffect(() => {
    if (!expanded) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setExpanded(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [expanded]);

  function changeFish(kind: FishKind, difference: number) {
    setLayout(previous => ({ ...previous, counts: { ...previous.counts, [kind]: limit(previous.counts[kind] + difference, 0, fishSpecies[kind].max) } }));
  }

  function canvasPoint(surface: HTMLCanvasElement, clientX: number, clientY: number) {
    const rect = surface.getBoundingClientRect();
    return [(clientX - rect.left) / rect.width, (clientY - rect.top) / rect.height] as const;
  }

  function clearGhost() {
    scene3D.current?.previewScape(null, null);
    scene3D.current?.previewFish(null);
  }

  function previewItem(kind: BuilderKind, point: readonly [number, number]) {
    const aquarium = scene3D.current;
    if (!aquarium) return;
    if (isScapeKind(kind)) aquarium.previewScape(kind, aquarium.scapePoint(kind, ...point));
    else aquarium.previewFish(aquarium.fishPoint(...point), kind);
  }

  function commitItem(kind: BuilderKind, point: readonly [number, number]) {
    const aquarium = scene3D.current;
    if (!aquarium) return;
    if (isScapeKind(kind)) {
      const pose = aquarium.scapePoint(kind, ...point);
      if (pose) placeItem(kind, pose);
    } else {
      const position = aquarium.fishPoint(...point);
      if (!position || layout.counts[kind] >= fishSpecies[kind].max) return;
      aquarium.queueFish(kind, position);
      changeFish(kind, 1);
      setPlacing(null);
      clearGhost();
    }
  }

  function chooseCard(kind: BuilderKind) {
    setFoodMode(null);
    clearGhost();
    setSelectedScape(null);
    setSelectedFish(null);
    setPlacing(placing === kind ? null : kind);
  }

  function dragCard(event: DragEvent<HTMLElement>, kind: BuilderKind) {
    draggedCard.current = kind;
    event.dataTransfer.setData(scapeDragType, kind);
    event.dataTransfer.effectAllowed = "copy";
    setPlacing(null);
    clearGhost();
  }

  function endCardDrag() { draggedCard.current = null; clearGhost(); }

  function placeItem(kind: ScapeItemKind, pose: ScapePose) {
    const item = { ...pose, kind, id: crypto.randomUUID(), rotation: 0, scale: 1 };
    setPlaced(items => [...items, item]);
    setSelectedScape(item.id);
    setPlacing(null);
    clearGhost();
  }

  function editScape(update: Partial<Pick<PlacedScapeItem, "rotation" | "scale">>) {
    setPlaced(items => items.map(item => item.id === selectedScape ? { ...item, ...update } : item));
  }

  function endDrag(commit: boolean) {
    gesture3D.current = null;
    const creature = fishMove.current;
    fishMove.current = null;
    if (creature) {
      if (!commit) scene3D.current?.holdFish(creature.id, creature.position);
      scene3D.current?.holdFish(null);
      const positions = scene3D.current?.fishPositions();
      if (positions) try { localStorage.setItem(fishPositionKey, JSON.stringify(positions)); } catch { /* Storage may be disabled. */ }
      return;
    }
    const moving = moveScape.current;
    moveScape.current = null;
    if (!moving) return;
    if (commit && moving.pose) {
      const pose = moving.pose;
      setPlaced(items => items.map(item => item.id === moving.id ? { ...item, ...pose } : item));
    } else scene3D.current?.setPlacedScape(placed, selectedScape);
  }

  function scapeDragOver(event: DragEvent<HTMLCanvasElement>) {
    const kind = draggedCard.current;
    if (!kind) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    previewItem(kind, canvasPoint(event.currentTarget, event.clientX, event.clientY));
  }

  function scapeDrop(event: DragEvent<HTMLCanvasElement>) {
    if (!event.dataTransfer.types.includes(scapeDragType)) return;
    event.preventDefault();
    const kind = event.dataTransfer.getData(scapeDragType);
    if (isBuilderKind(kind)) commitItem(kind, canvasPoint(event.currentTarget, event.clientX, event.clientY));
    endCardDrag();
  }

  function startDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (mode !== "3d" || !scene3D.current || event.button !== 0 || !event.isPrimary) return;
    const aquarium = scene3D.current;
    const point = canvasPoint(event.currentTarget, event.clientX, event.clientY);
    if (foodMode) {
      const position = aquarium.fishPoint(...point);
      if (position) {
        aquarium.feed(foodMode, position);
        setFoodMode(null);
        setPaused(false);
      }
      return;
    }
    if (placing) {
      commitItem(placing, point);
      return;
    }
    const hit = aquarium.pickScape(...point);
    const item = placed.find(item => item.id === hit);
    setSelectedScape(item?.id ?? null);
    setSelectedFish(null);
    if (item) {
      moveScape.current = { id: item.id, kind: item.kind, pose: null };
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    const creature = aquarium.pickFish(...point);
    if (creature) {
      fishMove.current = creature;
      setSelectedFish(creature);
      aquarium.holdFish(creature.id);
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    gesture3D.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function movePointer(event: PointerEvent<HTMLCanvasElement>) {
    if (!event.isPrimary) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (mode === "3d") {
      const aquarium = scene3D.current;
      if (!aquarium) return;
      const point = canvasPoint(event.currentTarget, event.clientX, event.clientY);
      if (!placing && !event.buttons) aquarium.disturbShrimp(...point);
      if (placing) {
        previewItem(placing, point);
        return;
      }
      const creature = fishMove.current;
      if (creature) {
        const position = aquarium.fishPoint(...point, creature.position);
        if (position) aquarium.holdFish(creature.id, position);
        return;
      }
      const moving = moveScape.current;
      if (moving) {
        const pose = aquarium.scapePoint(moving.kind, ...point, moving.id);
        if (pose) { moving.pose = pose; aquarium.moveScape(moving.id, pose); }
        return;
      }
      const gesture = gesture3D.current;
      if (!gesture || !scene3D.current) return;
      scene3D.current.orbit((event.clientX - gesture.x) / rect.width, (event.clientY - gesture.y) / rect.height);
      gesture.x = event.clientX;
      gesture.y = event.clientY;
      return;
    }
    if (!paused && event.pointerType === "mouse") {
      const view = limit((event.clientX - rect.left) / rect.width * 2 - 1, -1, 1);
      tank.current?.style.setProperty("--aquarium-offset", `${view * -9}px`);
      scene.current?.setView(view);
    }
  }

  function removeSelection() {
    if (selectedFish) {
      scene3D.current?.removeFish(selectedFish.id);
      changeFish(selectedFish.kind, -1);
      setSelectedFish(null);
    } else if (selectedScape) {
      setPlaced(items => items.filter(item => item.id !== selectedScape));
      setSelectedScape(null);
    }
  }
  useEffect(() => {
    if (!selectedFish && !selectedScape) return;
    const listener = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(target.tagName))) return;
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        removeSelection();
      }
    };
    window.addEventListener("keydown",listener);
    return () => window.removeEventListener("keydown",listener);
  }, [selectedFish, selectedScape]);

  function resetView() {
    tank.current?.style.removeProperty("--aquarium-offset");
    scene.current?.setView(0);
  }

  async function toggleFullscreen() {
    if (document.fullscreenElement === tank.current) return document.exitFullscreen();
    if (expanded) return setExpanded(false);
    if (document.fullscreenEnabled && tank.current?.requestFullscreen) {
      try {
        await tank.current.requestFullscreen();
        return;
      } catch {
        // Embedded browsers can expose the API while refusing the request.
      }
    }
    setExpanded(true);
  }

  return (
    <main className="hub aquarium-page">
      <div className="hub-container">
        <header className="hub-tools-toolbar">
          <Link to="/" className="hub-brand"><img src="/avatar.png" width="42" height="42" alt="" /><span>TeaZ</span></Link>
          <Link to="/dao-tra" className="aquarium-island">Đảo Trà</Link>
        </header>
        <div className="aquarium-heading">
          <Fish aria-hidden="true" size={24} />
          <h1>Ngắm cá</h1>
          <p>Hồ kính {aquariumSizeCm.length} × {aquariumSizeCm.depth} × {aquariumSizeCm.height} cm</p>
        </div>
        <div className={`aquarium-tank aquarium-mode-${mode}${expanded ? " aquarium-expanded" : ""}`} ref={tank}
          style={{ "--aquarium-zoom": mode === "2d" ? zoom : 1 } as React.CSSProperties}>
          {mode === "2d" && <img className="aquarium-plate" src="/ho-ca-teaz.webp" alt="" fetchPriority="high" />}
          <canvas key={mode} ref={canvas} role="img" aria-label="Hồ thủy sinh với cá bơi ở nhiều lớp nước"
            onPointerDown={startDrag} onPointerMove={movePointer} onPointerUp={() => endDrag(true)}
            onPointerCancel={() => endDrag(false)} onLostPointerCapture={() => endDrag(false)}
            onPointerLeave={() => { resetView(); if (placing) clearGhost(); }}
            onDragOver={scapeDragOver} onDrop={scapeDrop}
            onDragLeave={clearGhost} />
          {mode === "3d" && selectedFish && <div className="aquarium-scape-toolbar" role="group" aria-label="Chỉnh cá">
            <strong>{fishSpecies[selectedFish.kind].name}</strong>
            <button type="button" onClick={removeSelection}>Xóa</button>
          </div>}
          {mode === "3d" && scapeSelection && <div className="aquarium-scape-toolbar" role="group" aria-label="Chỉnh vật thể">
            <strong>{scapeItems[scapeSelection.kind].label}</strong>
            <button type="button" onClick={() => editScape({ rotation: scapeSelection.rotation + Math.PI / 12 })}>Xoay</button>
            <label>Kích thước <input type="range" aria-label="Kích thước" min=".5" max="2" step=".05"
              value={scapeSelection.scale} onChange={event => editScape({ scale: Number(event.target.value) })} /></label>
            <button type="button" onClick={() => {
              const item = { ...scapeSelection, id: crypto.randomUUID() };
              const x = limit(item.position[0] + .42, -5.3, 5.3);
              const pose = scene3D.current?.duplicateScapePose(x, item.position[2]);
              setPlaced(items => [...items, { ...item, ...pose }]);
              setSelectedScape(item.id);
            }}>Nhân bản</button>
            <button type="button" onClick={() => {
              setPlaced(items => items.filter(item => item.id !== selectedScape));
              setSelectedScape(null);
            }}>Xóa</button>
          </div>}
          {mode === "3d" && <div className="aquarium-angles" role="group" aria-label="Góc nhìn hồ 3D">
            {angles.map(([id, name]) => <button key={id} type="button" onClick={() => scene3D.current?.setAngle(id)}>{name}</button>)}
          </div>}
          <div className="aquarium-zoom" role="group" aria-label="Thu phóng hồ">
            <button type="button" aria-label="Thu nhỏ hồ" disabled={zoom <= 1} onClick={() => setZoom(value => limit(value - .25, 1, zoomLimit))}><ZoomOut size={19} aria-hidden="true" /></button>
            <button type="button" aria-label="Đặt lại độ phóng đại" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
            <button type="button" aria-label="Phóng to hồ" disabled={zoom >= zoomLimit} onClick={() => setZoom(value => limit(value + .25, 1, zoomLimit))}><ZoomIn size={19} aria-hidden="true" /></button>
          </div>
          {mode === "3d" && <div className="aquarium-graphics">
            <button type="button" className="aquarium-graphics-toggle" aria-expanded={graphicsOpen}
              aria-controls="aquarium-graphics-options" onClick={() => setGraphicsOpen(open => !open)}>
              <Sparkles size={16} aria-hidden="true" /> Đồ họa
            </button>
            {graphicsOpen && <div id="aquarium-graphics-options" className="aquarium-graphics-options">
              <label>Chất lượng hình ảnh
                <select value={quality} onChange={event => setQuality(event.target.value as QualityChoice)}>
                  <option value="auto">Tự động</option>
                  {Object.entries(aquariumQuality).map(([value, preset]) =>
                    <option key={value} value={value}>{preset.label}</option>)}
                </select>
              </label>
              <span>Mẫu GLB · {fishKinds.length} giống cá</span>
              <a href={import.meta.env.BASE_URL + "aquarium-photo-credits.txt"} target="_blank" rel="noreferrer">Nguồn ảnh mẫu GLB</a>
              <a href={import.meta.env.BASE_URL + "textures/fish/credits.json"} target="_blank" rel="noreferrer">Nguồn ảnh theo loài</a>
              <label>Màu sắc
                <select value={color} onChange={event => setColor(event.target.value as AquariumColor)}>
                  <option value="natural">Tự nhiên</option>
                  <option value="vivid">Rực rỡ</option>
                </select>
              </label>
            </div>}
          </div>}
          {mode === "3d" && foodMode && <p className="aquarium-feed-note" role="status">Chạm vào hồ để rải {foodMode === "pellets" ? "cám chìm" : "cám nổi"}. Nhấn Esc để hủy.</p>}
          <div className="aquarium-controls" aria-label="Điều khiển hồ cá">
            {mode === "3d" && <>
              <label className="aquarium-feed-control">Cho ăn
                <select aria-label="Cho ăn" value={foodMode ?? ""} onChange={event => {
                  setPlacing(null);
                  clearGhost();
                  setFoodMode(event.target.value as AquariumFood || null);
                }}>
                  <option value="">Chọn thức ăn</option>
                  <option value="pellets">Cám viên chìm</option>
                  <option value="flakes">Cám nổi / bột vi sinh</option>
                </select>
              </label>
            </>}
            <button type="button" onClick={() => setPaused(value => !value)}>
              {paused ? <Play size={18} aria-hidden="true" /> : <Pause size={18} aria-hidden="true" />}
              {paused ? "Tiếp tục" : "Tạm dừng"}
            </button>
            <button type="button" onClick={() => void toggleFullscreen()}>
              {fullscreen || expanded ? <Minimize size={18} aria-hidden="true" /> : <Maximize size={18} aria-hidden="true" />}
              {fullscreen || expanded ? "Thu nhỏ" : "Toàn màn hình"}
            </button>
            <button type="button" onClick={() => { setGraphicsError(false); setZoom(1); setFoodMode(null); setMode(mode === "3d" ? "2d" : "3d"); }}>{mode === "3d" ? "Xem 2D" : "Xem 3D"}</button>
          </div>
        </div>
        {graphicsError ? <p role="status" className="aquarium-view-note">Trình duyệt chưa chạy được WebGL. Hồ đang mở ở chế độ 2D.</p>
          : mode === "3d" && <p className="aquarium-view-note">Kéo nền hồ để xoay. Đưa chuột đến chỗ muốn xem rồi lăn để zoom, kể cả nền sát kính.</p>}
        <div className="aquarium-workbench">
          {mode === "3d" && (
            <section className="aquarium-scape-panel">
              <div className="aquarium-species-filters" role="group" aria-label="Danh mục bố cục">
                {([["fish","Sinh vật"],["plants","Cây thủy sinh"],["hardscape","Đất & Đá"]] as const).map(([tab,label]) =>
                  <button type="button" key={tab} aria-pressed={builderTab === tab} onClick={() => setBuilderTab(tab)}>{label}</button>)}
              </div>
              <p role="status">{placing ? `Chạm vào hồ để đặt ${isScapeKind(placing) ? scapeItems[placing].label : fishSpecies[placing].name}.`
                : "Chọn hoặc kéo vật thể vào hồ."}</p>
              <div className="aquarium-scape-builder">
                <div className="aquarium-scape-cards">
                  {(Object.keys(scapeItems) as ScapeItemKind[]).filter(kind =>
                    builderTab === "fish" ? isShrimp(kind) || kind === "snail"
                      : !isShrimp(kind) && kind !== "snail"
                      && (scapeItems[kind].surface || kind === "mound") === (builderTab === "hardscape")).map(kind =>
                    <button type="button" draggable key={kind} aria-pressed={placing === kind}
                      onClick={() => chooseCard(kind)} onDragStart={event => dragCard(event,kind)} onDragEnd={endCardDrag}>
                      {thumbnails[kind] && <img src={thumbnails[kind]} draggable={false} alt="" />}
                      <span>{scapeItems[kind].label}</span>
                      {!!health[kind] && <small className="aquarium-weak">Đang yếu · {health[kind]}</small>}
                    </button>)}
                </div>
                {builderTab === "fish"
                  ? <a href={import.meta.env.BASE_URL + "textures/invertebrates/credits.json"} target="_blank" rel="noreferrer">Nguồn ảnh tép và ốc</a>
                  : <a href={import.meta.env.BASE_URL + "models/aquascape/catalog.json"} target="_blank" rel="noreferrer">Nguồn mô hình</a>}
                <button type="button" disabled={!placed.length} onClick={() => {
                  setPlaced([]); setSelectedScape(null); setPlacing(null); clearGhost();
                }}>Xóa tất cả vật đã đặt</button>
              </div>
            </section>
          )}
          {(mode === "2d" || builderTab === "fish") && <section className="aquarium-species-panel">
            <h2><Fish size={18} aria-hidden="true" /> Sinh vật trong bể</h2>
            <p>{fishKinds.length} giống cá · {Object.values(layout.counts).reduce((sum, count) => sum + count, 0)} cá thể</p>
            <div className="aquarium-species-filters" aria-label="Lọc sinh vật">
              <button type="button" aria-pressed={catalogFilter === "all"} onClick={() => setCatalogFilter("all")}>Tất cả</button>
              <button type="button" aria-pressed={catalogFilter === "stocked"} onClick={() => setCatalogFilter("stocked")}>Trong bể</button>
            </div>
            <div className="aquarium-species-grid">
              {fishKinds.filter(kind => catalogFilter === "all" ||
                layout.counts[kind] > 0).map(kind => {
                const { name, scientific, description, max, lengthCm } = fishSpecies[kind];
                const count = layout.counts[kind];
                return (
                  <article key={kind} className="aquarium-species-card" data-stocked={count > 0}
                    draggable={mode === "3d" && count < max} onDragStart={event => dragCard(event,kind)} onDragEnd={endCardDrag}>
                    <CatalogIllustration kind={kind} name={name} />
                    <h3>{name}</h3>
                    <i>{scientific}</i>
                    <small>Khoảng {lengthCm.toLocaleString("vi-VN")} cm tính cả đuôi</small>
                    <p>{description}</p>
                    {mode === "3d" && !!health[kind] && <small className="aquarium-weak">Đang yếu · {health[kind]}</small>}
                    {mode === "3d" && <button type="button" aria-pressed={placing === kind} disabled={count >= max}
                      onClick={() => chooseCard(kind)}>Đặt vào hồ</button>}
                    <div className="aquarium-counter">
                      <button type="button" aria-label={`Bớt ${name.toLowerCase()}`} disabled={!count} onClick={() => changeFish(kind, -1)}>−</button>
                      <output aria-label={`Số lượng ${name.toLowerCase()}`}>{count}</output>
                      <button type="button" aria-label={`Thêm ${name.toLowerCase()}`} disabled={count >= max} onClick={() => changeFish(kind, 1)}>+</button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>}
        </div>
      </div>
    </main>
  );
}
