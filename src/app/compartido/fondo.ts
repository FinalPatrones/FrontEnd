import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Fondo ambiental compartido: aurora esmeralda y rejilla sutil. */
@Component({
  selector: 'aud-fondo',
  template: `
    <span class="aurora"></span>
    <span class="rejilla"></span>
  `,
  host: { 'aria-hidden': 'true' },
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: -1;
      display: block;
      overflow: hidden;
      pointer-events: none;
      background: var(--bg-primary);
    }

    .aurora {
      position: absolute;
      inset: -20%;
      filter: blur(80px);
      opacity: 0.7;
      background:
        radial-gradient(40% 40% at 18% 20%, rgba(0, 212, 154, 0.4), transparent 70%),
        radial-gradient(35% 35% at 82% 28%, rgba(56, 189, 248, 0.3), transparent 70%),
        radial-gradient(40% 40% at 50% 92%, rgba(100, 245, 192, 0.22), transparent 70%);
      animation: deriva 18s ease-in-out infinite alternate;
    }

    .rejilla {
      position: absolute;
      inset: 0;
      background-image:
        linear-gradient(var(--border-default) 1px, transparent 1px),
        linear-gradient(90deg, var(--border-default) 1px, transparent 1px);
      background-size: 56px 56px;
      opacity: 0.35;
      -webkit-mask-image: radial-gradient(ellipse at 50% 25%, #000 15%, transparent 72%);
      mask-image: radial-gradient(ellipse at 50% 25%, #000 15%, transparent 72%);
    }

    @keyframes deriva {
      to {
        transform: translate3d(4%, 3%, 0) scale(1.1);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Fondo {}
