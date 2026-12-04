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
  jiggleDelay: number;
  jiggleDuration: number;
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
    const size = 0.28 + Math.random() * 0.55;
    const duration = 18 + Math.random() * 20 * (1.15 - size);
    return {
      i,
      left: Math.random() * 110 - 8,
      size,
      delay: -Math.random() * duration,
      duration,
      jiggleDelay: -Math.random() * 14,
      jiggleDuration: 10 + Math.random() * 12,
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
    const size = 0.34 + Math.random() * 0.22;
    return [piece(0, 0, flip * size, size * 0.9, 0.28 + Math.random() * 0.14)];
  }
  if (style === 1) {
    const size = 0.55 + Math.random() * 0.18;
    return [
      piece(0, 16, flip * size, size * 0.86, 0.34),
      piece(78, 0, -flip * size * 0.72, size * 0.78, 0.28),
    ];
  }
  if (style === 2) {
    const size = 0.7 + Math.random() * 0.22;
    return [
      piece(8, 34, flip * size, size * 0.92, 0.36),
      piece(34, 0, -flip * size * 0.58, size * 0.66, 0.28),
    ];
  }
  const size = 0.9 + Math.random() * 0.3;
  return [piece(0, 0, flip * size, size * 0.4, 0.18 + Math.random() * 0.1, 0.8, true)];
}

function cloudPuffs(count: number): CloudPuff[] {
  return Array.from({ length: count }, (_, i) => {
    const style = i % 4;
    const duration = style === 0 ? 28 + Math.random() * 14 : 42 + Math.random() * 20;
    return {
      i,
      top: 4 + Math.random() * 48,
      delay: -Math.random() * duration,
      duration,
      pieces: cloudPieces(style),
    };
  });
}

function rainDrops(count: number): RainDrop[] {
  return Array.from({ length: count }, (_, i) => {
    const slant = -8 - Math.random() * 10;
    return {
      i,
      left: Math.random() * 100,
      height: 18 + Math.random() * 42,
      opacity: 0.14 + Math.random() * 0.28,
      delay: -Math.random() * 2.2,
      duration: 0.75 + Math.random() * 0.9,
      drift: Math.tan((slant * Math.PI) / 180) * 720,
      slant,
    };
  });
}

/**
 * Soft full-screen weather overlay (rain / snow / clouds / sun / storm).
 * Kept sparse and low-opacity so prayer text stays readable.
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
            >
              <span
                class="jiggle"
                [style.--size]="f.size"
                [style.--jdelay]="f.jiggleDelay + 's'"
                [style.--jdur]="f.jiggleDuration + 's'"
              >
                <span
                  class="crystal"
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
  /** Fewer particles than the house board so the prayer grid stays clear. */
  readonly drops = rainDrops(18);
  readonly flakes = snowFlakes(16);
  readonly clouds = cloudPuffs(4);
}
