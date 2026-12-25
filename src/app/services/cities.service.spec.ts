import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { CitiesService } from './cities.service';
import { CITIES, FALLBACK_CITIES, setCities } from '../data/cities';

describe('CitiesService', () => {
  let service: CitiesService;
  let http: HttpTestingController;

  beforeEach(() => {
    setCities(FALLBACK_CITIES);
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
    });
    service = TestBed.inject(CitiesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    setCities(FALLBACK_CITIES);
  });

  it('loads nationwide cities from the asset file', () => {
    let result = CITIES;
    service.load().subscribe((cities) => {
      result = cities;
    });
    http.expectOne('/assets/us-cities.json').flush([
      ['warren-mi', 'Warren', 'MI', 42.5145, -83.0147, 'America/Detroit'],
      ['buffalo-ny', 'Buffalo', 'NY', 42.8864, -78.8784, 'America/New_York'],
    ]);
    expect(result.map((city) => city.id)).toEqual(['warren-mi', 'buffalo-ny']);
    expect(service.snapshot.map((city) => city.state)).toEqual(['MI', 'NY']);
  });

  it('keeps the house fallback list if the asset cannot load', () => {
    let result = CITIES;
    service.load().subscribe((cities) => {
      result = cities;
    });
    http.expectOne('/assets/us-cities.json').error(new ProgressEvent('error'));
    expect(result).toEqual(FALLBACK_CITIES);
  });
});
