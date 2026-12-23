import {
  BATCH_SIZE,
  CommuneRow,
  EtalabCommune,
  fetchCentres,
  RawExecutor,
  placeNetworks,
  toRows,
  upsertCommunes,
} from './communes';

const commune = (over: Partial<EtalabCommune>): EtalabCommune => ({
  code: '34172',
  nom: 'Montpellier',
  type: 'commune-actuelle',
  departement: '34',
  region: '76',
  ...over,
});

describe('toRows', () => {
  const regionIds = new Map([['76', 5]]);

  it('keeps current communes of a known region, with their centre', () => {
    const centres = new Map<string, [number, number]>([
      ['34172', [3.87, 43.61]],
    ]);
    expect(toRows([commune({})], regionIds, centres)).toEqual([
      {
        code: '34172',
        name: 'Montpellier',
        department: '34',
        regionId: 5,
        longitude: 3.87,
        latitude: 43.61,
      },
    ]);
  });

  it('leaves the position empty without a centre', () => {
    const [row] = toRows([commune({})], regionIds);
    expect(row.latitude).toBeNull();
    expect(row.longitude).toBeNull();
  });

  it('skips delegated communes and regions that are not in the table', () => {
    const rows = toRows(
      [
        commune({ type: 'commune-deleguee', code: '34001' }),
        commune({ region: '977', code: '97701' }),
        commune({ code: '34002' }),
      ],
      regionIds,
    );
    expect(rows.map((r) => r.code)).toEqual(['34002']);
  });
});

describe('fetchCentres', () => {
  const answer = (body: unknown, ok = true): typeof fetch =>
    jest.fn().mockResolvedValue({
      ok,
      status: ok ? 200 : 503,
      json: () => Promise.resolve(body),
    });

  it('reads [longitude, latitude] by code and ignores communes without centre', async () => {
    const centres = await fetchCentres(
      answer([
        {
          code: '34172',
          centre: { type: 'Point', coordinates: [3.87, 43.61] },
        },
        { code: '34001' },
        { code: '34002', centre: { coordinates: ['x', 1] } },
      ]),
    );
    expect([...centres]).toEqual([['34172', [3.87, 43.61]]]);
  });

  it('returns no centre and warns when the API does not answer', async () => {
    const log = jest.fn();
    expect((await fetchCentres(answer({}, false), log)).size).toBe(0);
    const down = jest.fn().mockRejectedValue(new Error('fetch failed'));
    expect((await fetchCentres(down, log)).size).toBe(0);
    expect(log).toHaveBeenCalledTimes(2);
    expect(String(log.mock.calls[1])).toContain('fetch failed');
  });
});

describe('upsertCommunes', () => {
  const row = (i: number): CommuneRow => ({
    code: String(i).padStart(5, '0'),
    name: `Commune ${i}`,
    department: '34',
    regionId: 5,
    latitude: null,
    longitude: i,
  });

  it('writes the rows in batches, as one array per column', async () => {
    const calls: unknown[][] = [];
    const db: RawExecutor = {
      $executeRaw: (_query, ...values) => {
        calls.push(values);
        return Promise.resolve(0);
      },
    };
    await upsertCommunes(
      db,
      Array.from({ length: BATCH_SIZE + 1 }, (_, i) => row(i)),
    );

    expect(calls).toHaveLength(2);
    expect((calls[0][0] as string[]).length).toBe(BATCH_SIZE);
    expect((calls[1][0] as string[]).length).toBe(1);
    expect(calls[0]).toHaveLength(6);
  });

  it('does nothing without rows', async () => {
    const execute = jest.fn();
    await upsertCommunes({ $executeRaw: execute }, []);
    expect(execute).not.toHaveBeenCalled();
  });
});

describe('placeNetworks', () => {
  it('only fills a missing position, from a commune that has a centre', async () => {
    const queries: string[] = [];
    const db: RawExecutor = {
      $executeRaw: (query) => {
        queries.push(query.join('?'));
        return Promise.resolve(3);
      },
    };

    expect(await placeNetworks(db)).toBe(3);

    const sql = queries[0];
    expect(sql).toContain('UPDATE "Network"');
    // A coordinate that is written is never overwritten, even half of a position, a commune without centre gives nothing.
    expect(sql).toContain('n."latitude" IS NULL AND n."longitude" IS NULL');
    expect(sql).toContain('c."latitude" IS NOT NULL');
  });
});
