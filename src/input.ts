import type { Renderer } from './render/renderer';

export interface GestureHandlers {
  tap(x: number, y: number): void;
  /** Return true to treat this one-finger drag as drawing instead of panning. */
  drawStart(x: number, y: number, snap: boolean): boolean;
  drawMove(x: number, y: number): void;
  drawEnd(x: number, y: number): void;
  drawCancel(): void;
}

type Mode = 'none' | 'pending' | 'pan' | 'draw' | 'pinch';

const TAP_SLOP = 9;

export class Input {
  private pointers = new Map<number, { x: number; y: number }>();
  private mode: Mode = 'none';
  private start = { x: 0, y: 0 };
  private last = { x: 0, y: 0 };
  private pinch = { dist: 1, x: 0, y: 0 };

  constructor(
    private el: HTMLElement,
    private renderer: Renderer,
    private h: GestureHandlers,
  ) {
    el.addEventListener('pointerdown', this.down, { passive: false });
    // Window listeners keep the drag alive if the finger slides onto HUD buttons.
    // Touch skips setPointerCapture — Safari fires pointercancel if we capture.
    window.addEventListener('pointermove', this.move, { passive: false, capture: true });
    window.addEventListener('pointerup', this.up, { capture: true });
    window.addEventListener('pointercancel', this.cancel, { capture: true });
    el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    el.addEventListener('wheel', this.wheel, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private down = (e: PointerEvent) => {
    if (e.cancelable) e.preventDefault();
    if (e.pointerType === 'mouse') {
      try {
        this.el.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic or already-released pointers can't be captured; window listeners still track the drag.
      }
    }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 1) {
      this.start = { x: e.clientX, y: e.clientY };
      this.last = { ...this.start };
      if (e.pointerType === 'mouse' && e.button !== 0) this.mode = 'pan';
      else this.mode = this.h.drawStart(e.clientX, e.clientY, e.pointerType !== 'mouse') ? 'draw' : 'pending';
    } else if (this.pointers.size === 2) {
      if (this.mode === 'draw') this.h.drawCancel();
      this.mode = 'pinch';
      this.pinch = this.pinchState();
    }
  };

  private move = (e: PointerEvent) => {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    if (e.cancelable) e.preventDefault();
    p.x = e.clientX;
    p.y = e.clientY;
    switch (this.mode) {
      case 'pending':
        if (Math.hypot(e.clientX - this.start.x, e.clientY - this.start.y) <= TAP_SLOP) break;
        this.mode = 'pan';
        this.panFrom(this.last, { x: e.clientX, y: e.clientY });
        this.last = { x: e.clientX, y: e.clientY };
        break;
      case 'pan':
        this.panFrom(this.last, { x: e.clientX, y: e.clientY });
        this.last = { x: e.clientX, y: e.clientY };
        break;
      case 'draw':
        this.h.drawMove(e.clientX, e.clientY);
        break;
      case 'pinch': {
        const next = this.pinchState();
        this.renderer.zoomAt(this.pinch.dist / next.dist, next.x, next.y);
        this.panFrom(this.pinch, next);
        this.pinch = next;
        break;
      }
    }
  };

  private up = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    if (this.pointers.size === 1) {
      if (this.mode === 'pending') this.h.tap(e.clientX, e.clientY);
      if (this.mode === 'draw') this.h.drawEnd(e.clientX, e.clientY);
    }
    this.release(e.pointerId);
  };

  private cancel = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    if (this.mode === 'draw') this.h.drawCancel();
    this.release(e.pointerId);
  };

  private release(id: number) {
    this.pointers.delete(id);
    if (this.pointers.size === 0) this.mode = 'none';
    else if (this.pointers.size === 1 && this.mode === 'pinch') {
      this.mode = 'pan';
      const rest = [...this.pointers.values()][0];
      this.last = { ...rest };
    }
  }

  private wheel = (e: WheelEvent) => {
    e.preventDefault();
    const scale = e.deltaMode === 1 ? 30 : 1;
    this.renderer.zoomAt(Math.exp(e.deltaY * scale * 0.0015), e.clientX, e.clientY);
  };

  private pinchState() {
    const [a, b] = [...this.pointers.values()];
    return { dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  private panFrom(from: { x: number; y: number }, to: { x: number; y: number }) {
    const a = this.renderer.groundAt(from.x, from.y);
    const b = this.renderer.groundAt(to.x, to.y);
    if (a && b) this.renderer.panBy(a.x - b.x, a.z - b.z);
  }
}
