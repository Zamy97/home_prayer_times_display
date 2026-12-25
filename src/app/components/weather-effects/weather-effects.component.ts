import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { WeatherEffect } from '../../services/weather.service';

type RainDrop = {
  i: number;
  left: number;
  height: number;
  opacity: number;
  delay: number;
  duration: number;
  drift: number;
  slant: number;
};

type SnowFlake = {
  i: number;
  left: number;
  size: number;
  delay: number;
  duration: number;
  wind: number;
  sway: number;
  swayDelay: number;
  swayDuration: number;
  spinDuration: number;
  spinDir: 1 | -1;
  image: number;
};

type CloudPiece = {
  x: number;
  y: number;
  sx: number;
  sy: number;
  opacity: number;
  blur: number;
  sheet: boolean;
};

type CloudPuff = {
  i: number;
  top: number;
  delay: number;
  duration: number;
  pieces: CloudPiece[];
};

function snowFlakes(count: number): SnowFlake[] {
  return Array.from({ length: count }, (_, i) => {
    const size = 0.38 + Math.random() * 0.65;
    const duration = 14 + Math.random() * 14 * (1.15 - size);
    const swayDuration = 3.2 + Math.random() * 3.6;
    return {
      i,
      // Spread across the full board so flakes aren’t clustered.
      left: (i / count) * 106 - 3 + (Math.random() * 6 - 3),
      size,
      delay: -Math.random() * duration,
      duration,
      // Subtle, mostly-consistent breeze drift over the full fall.
      wind: -12 + Math.random() * 52,
      // Gentle sinusoidal sway (in px) instead of a wide linear slide.
      sway: 10 + Math.random() * 16,
      swayDelay: -Math.random() * swayDuration,
      swayDuration,
      spinDuration: 14 + Math.random() * 18,
      spinDir: Math.random() < 0.5 ? -1 : 1,
      image: 1 + Math.floor(Math.random() * 3),
    };
  });
}

function piece(
  x: number,
  y: number,
  sx: number,
  sy: number,
  opacity: number,
  blur = 0,
  sheet = false
): CloudPiece {
  return { x, y, sx, sy, opacity, blur, sheet };
}

function cloudPieces(style: number): CloudPiece[] {
  const flip = Math.random() < 0.5 ? -1 : 1;
  if (style === 0) {
    const size = 0.42 + Math.random() * 0.28;
    return [piece(0, 0, flip * size, size * 0.9, 0.42 + Math.random() * 0.18)];
  }
  if (style === 1) {
    const size = 0.62 + Math.random() * 0.22;
    return [
      piece(0, 16, flip * size, size * 0.86, 0.5),
      piece(78, 0, -flip * size * 0.72, size * 0.78, 0.42),
    ];
  }
  if (style === 2) {
    const size = 0.78 + Math.random() * 0.26;
    return [
      piece(8, 34, flip * size, size * 0.92, 0.52),
      piece(34, 0, -flip * size * 0.58, size * 0.66, 0.4),
    ];
  }
  const size = 1 + Math.random() * 0.35;
  return [piece(0, 0, flip * size, size * 0.4, 0.28 + Math.random() * 0.12, 0.7, true)];
}

function cloudPuffs(count: number): CloudPuff[] {
  return Array.from({ length: count }, (_, i) => {
    const style = i % 4;
    const duration = style === 0 ? 24 + Math.random() * 12 : 36 + Math.random() * 18;
    return {
      i,
      top: 2 + Math.random() * 58,
      delay: -Math.random() * duration,
      duration,
      pieces: cloudPieces(style),
    };
  });
}

function rainDrops(count: number): RainDrop[] {
  return Array.from({ length: count }, (_, i) => {
    const slant = -8 - Math.random() * 12;
    return {
      i,
      // Even columns across the whole display, with a little jitter.
      left: (i / count) * 100 + (Math.random() * 2.4 - 1.2),
      height: 26 + Math.random() * 56,
      opacity: 0.32 + Math.random() * 0.4,
      delay: -Math.random() * 2.4,
      duration: 0.55 + Math.random() * 0.75,
      drift: Math.tan((slant * Math.PI) / 180) * 720,
      slant,
    };
  });
}

/**
 * Full-screen weather overlay (rain / snow / clouds / sun / storm).
 * Noticeable across the board, but still light enough to read prayer times.
 */
@Component({
  selector: 'app-weather-effects',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (effect && effect !== 'none') {
      <div class="fx" [attr.data-effect]="effect" aria-hidden="true">
        @if (effect === 'sun') {
          <div class="sun-glow"></div>
        }
        @if (effect === 'rain' || effect === 'storm') {
          @for (d of drops; track d.i) {
            <span
              class="drop"
              [style.--left]="d.left"
              [style.--h]="d.height"
              [style.--o]="d.opacity"
              [style.--delay]="d.delay + 's'"
              [style.--dur]="d.duration + 's'"
              [style.--drift]="d.drift + 'px'"
              [style.--slant]="d.slant + 'deg'"
            ></span>
          }
        }
        @if (effect === 'snow') {
          @for (f of flakes; track f.i) {
            <span
              class="flake"
              [style.--left]="f.left"
              [style.--delay]="f.delay + 's'"
              [style.--dur]="f.duration + 's'"
              [style.--wind]="f.wind + 'px'"
            >
              <span
                class="jiggle"
                [style.--size]="f.size"
                [style.--sway]="f.sway + 'px'"
                [style.--sdelay]="f.swayDelay + 's'"
                [style.--sdur]="f.swayDuration + 's'"
              >
                <span
                  class="crystal"
                  [style.--size]="f.size"
                  [style.--spindur]="f.spinDuration + 's'"
                  [style.--spindir]="f.spinDir"
                  [style.background-image]="'url(/assets/weather-effects/snow' + f.image + '.png)'"
                ></span>
              </span>
            </span>
          }
        }
        @if (effect === 'clouds') {
          @for (c of clouds; track c.i) {
            <span
              class="cloud-base"
              [style.--top]="c.top"
              [style.--delay]="c.delay + 's'"
              [style.--dur]="c.duration + 's'"
            >
              @for (piece of c.pieces; track $index) {
                <span
                  class="cloud"
                  [class.sheet]="piece.sheet"
                  [style.--x]="piece.x"
                  [style.--y]="piece.y"
                  [style.--sx]="piece.sx"
                  [style.--sy]="piece.sy"
                  [style.--o]="piece.opacity"
                  [style.--blur]="piece.blur"
                ></span>
              }
            </span>
          }
        }
        @if (effect === 'storm') {
          <div class="haze"></div>
          <div class="bolt bolt-1"></div>
          <div class="bolt bolt-2"></div>
        }
      </div>
    }
  `,
  styleUrl: './weather-effects.component.scss',
})
export class WeatherEffectsComponent {
  @Input() effect: WeatherEffect = 'none';
  /** Enough coverage to notice across the whole display without hiding times. */
  readonly drops = rainDrops(36);
  readonly flakes = snowFlakes(30);
  readonly clouds = cloudPuffs(6);
}
