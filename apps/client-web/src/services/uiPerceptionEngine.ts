/**
 * UI Perception Engine for Nurse Rachel
 * Dual-Modality Perception: Visual (Canvas/Pixel capture) + Machine (Semantic DOM & State tree)
 */

export interface InteractiveDOMNode {
  index: number;
  id: string;
  tagName: string;
  type?: string;
  role?: string;
  name?: string;
  label: string;
  currentValue: string;
  placeholder?: string;
  disabled: boolean;
  rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface MachinePerceptionSnapshot {
  timestamp: string;
  url: string;
  viewport: {
    width: number;
    height: number;
  };
  activeModal: string | null;
  interactiveNodes: InteractiveDOMNode[];
  summary: {
    totalInputs: number;
    totalButtons: number;
    filledInputs: number;
    emptyInputs: number;
  };
}

export interface VisualPerceptionSnapshot {
  timestamp: string;
  dataUrl: string; // base64 webp/png rasterization
  width: number;
  height: number;
  nodesAnnotatedCount: number;
}

export class UIPerceptionEngine {
  /**
   * 1. Machine-Level Perception: Traverses the active DOM and builds an annotated interactive node tree
   */
  public static captureMachineState(activeModalId?: string | null): MachinePerceptionSnapshot {
    const root = activeModalId
      ? document.getElementById(activeModalId) || document.body
      : document.body;

    // Query all interactive elements
    const selector = 'input, textarea, select, button, [role="button"], [role="tab"], [contenteditable="true"]';
    const elements = Array.from(root.querySelectorAll(selector)) as HTMLElement[];

    const interactiveNodes: InteractiveDOMNode[] = [];
    let filledCount = 0;
    let emptyCount = 0;
    let buttonCount = 0;
    let inputCount = 0;

    let idx = 1;
    for (const el of elements) {
      // Ignore hidden or non-visible elements
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0 || window.getComputedStyle(el).display === 'none') {
        continue;
      }

      // Identify label or text context
      let label = el.getAttribute('aria-label') || el.getAttribute('title') || '';
      if (!label && el.id) {
        const labelEl = document.querySelector(`label[for="${el.id}"]`);
        if (labelEl) label = labelEl.textContent?.trim() || '';
      }
      if (!label && (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button')) {
        label = el.textContent?.trim().slice(0, 40) || '';
      }
      if (!label && el.getAttribute('placeholder')) {
        label = `Placeholder: ${el.getAttribute('placeholder')}`;
      }

      const tagName = el.tagName.toUpperCase();
      let currentValue = '';

      if (tagName === 'INPUT' || tagName === 'TEXTAREA') {
        inputCount++;
        currentValue = (el as HTMLInputElement).value || '';
        if (currentValue.trim()) {
          filledCount++;
        } else {
          emptyCount++;
        }
      } else if (tagName === 'BUTTON' || el.getAttribute('role') === 'button') {
        buttonCount++;
        currentValue = el.textContent?.trim().slice(0, 30) || '';
      }

      // Assign a temporary machine inspection data-attribute
      el.setAttribute('data-agent-node-idx', idx.toString());

      interactiveNodes.push({
        index: idx,
        id: el.id || `node_${idx}`,
        tagName,
        type: el.getAttribute('type') || undefined,
        role: el.getAttribute('role') || undefined,
        name: el.getAttribute('name') || undefined,
        label: label || `Interactive ${tagName} #${idx}`,
        currentValue,
        placeholder: el.getAttribute('placeholder') || undefined,
        disabled: (el as any).disabled || false,
        rect: {
          x: Math.round(rect.left),
          y: Math.round(rect.top),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        },
      });

      idx++;
    }

    return {
      timestamp: new Date().toISOString(),
      url: window.location.href,
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
      },
      activeModal: activeModalId || null,
      interactiveNodes,
      summary: {
        totalInputs: inputCount,
        totalButtons: buttonCount,
        filledInputs: filledCount,
        emptyInputs: emptyCount,
      },
    };
  }

  /**
   * 2. Visual-Level Perception: In-browser canvas rasterizer with Set-of-Marks (SoM) bounding boxes
   */
  public static async captureVisualStateWithSoM(): Promise<VisualPerceptionSnapshot> {
    const width = window.innerWidth;
    const height = window.innerHeight;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      throw new Error('Canvas 2D context not available');
    }

    // 1. Render dark slate base canvas matching clinical UI
    ctx.fillStyle = '#0f172a'; // slate-900
    ctx.fillRect(0, 0, width, height);

    // 2. Extract interactive nodes to construct Set-of-Marks visual bounding boxes
    const machine = this.captureMachineState();

    // 3. Render visual wireframe & bounding markers
    ctx.lineWidth = 2;
    ctx.font = 'bold 10px monospace';

    for (const node of machine.interactiveNodes) {
      const { x, y, width: w, height: h } = node.rect;

      // Draw element outline
      if (node.tagName === 'BUTTON') {
        ctx.strokeStyle = '#0d9488'; // teal-600
        ctx.fillStyle = 'rgba(13, 148, 136, 0.15)';
      } else {
        ctx.strokeStyle = '#38bdf8'; // sky-400
        ctx.fillStyle = 'rgba(56, 189, 248, 0.10)';
      }
      ctx.strokeRect(x, y, w, h);
      ctx.fillRect(x, y, w, h);

      // Draw Set-of-Marks Badge: [#idx]
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x, Math.max(0, y - 16), 28, 16);
      ctx.strokeStyle = '#38bdf8';
      ctx.strokeRect(x, Math.max(0, y - 16), 28, 16);

      ctx.fillStyle = '#38bdf8';
      ctx.fillText(`#${node.index}`, x + 4, Math.max(12, y - 4));
    }

    const dataUrl = canvas.toDataURL('image/png');

    return {
      timestamp: new Date().toISOString(),
      dataUrl,
      width,
      height,
      nodesAnnotatedCount: machine.interactiveNodes.length,
    };
  }

  /**
   * 3. Machine Actuation: Programmatically populates a DOM element and triggers synthetic reactive events
   */
  public static setElementValue(target: HTMLElement | string, value: string): boolean {
    const el: HTMLElement | null =
      typeof target === 'string'
        ? (document.querySelector(target) as HTMLElement)
        : target;

    if (!el) return false;

    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      // Native prototype setter ensures React controlled components detect changes
      const prototype = Object.getPrototypeOf(el);
      const nativeValueSetter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;

      if (nativeValueSetter) {
        nativeValueSetter.call(el, value);
      } else {
        el.value = value;
      }

      // Dispatch bubbles events
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new Event('blur', { bubbles: true }));

      // Add visual feedback ring
      el.classList.add('ring-2', 'ring-teal-400', 'bg-teal-500/10', 'transition-all');
      setTimeout(() => {
        el.classList.remove('ring-2', 'ring-teal-400', 'bg-teal-500/10');
      }, 4000);

      return true;
    }

    return false;
  }
}
