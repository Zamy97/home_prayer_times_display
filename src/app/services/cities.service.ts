import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map, shareReplay, tap } from 'rxjs/operators';
import { CITIES, City, FALLBACK_CITIES, parseCityRows, setCities } from '../data/cities';

@Injectable({ providedIn: 'root' })
export class CitiesService {
  private readonly http = inject(HttpClient);
  private load$?: Observable<City[]>;

  get snapshot(): City[] {
    return CITIES;
  }

  load(): Observable<City[]> {
    if (!this.load$) {
      this.load$ = this.http.get<unknown>('/assets/us-cities.json').pipe(
        map((rows) => {
          const parsed = parseCityRows(rows);
          return parsed.length ? parsed : FALLBACK_CITIES;
        }),
        catchError(() => of(FALLBACK_CITIES)),
        tap((cities) => setCities(cities)),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    }
    return this.load$;
  }
}
