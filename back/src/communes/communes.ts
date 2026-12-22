/** One commune of the package @etalab/decoupage-administratif (data/communes.json). */
export interface EtalabCommune {
  code: string;
  nom: string;
  type: string;
  departement: string;
  region: string;
}

export interface CommuneRow {
  code: string;
  name: string;
  department: string;
  regionId: number;
  latitude: number | null;
  longitude: number | null;
}

/** [longitude, latitude] by INSEE code. */
export type Centres = Map<string, [number, number]>;

export const GEO_API_URL =
  'https://geo.api.gouv.fr/communes?fields=code,centre&type=commune-actuelle';

/**
 * Keeps the current communes of the 18 regions of the Region table (the overseas
 * collectivities, such as Saint-Martin, have no region there).
 */
export function toRows(
  communes: EtalabCommune[],
  regionIds: Map<string, number>,
  centres: Centres = new Map(),
): CommuneRow[] {
  const rows: CommuneRow[] = [];
  for (const c of communes) {
    const regionId = regionIds.get(c.region);
    if (c.type !== 'commune-actuelle' || regionId === undefined) continue;
    const centre = centres.get(c.code);
    rows.push({
      code: c.code,
      name: c.nom,
      department: c.departement,
      regionId,
      longitude: centre?.[0] ?? null,
      latitude: centre?.[1] ?? null,
    });
  }
  return rows;
}

/**
 * Asks the official API for the centre of every commune. Without Internet (or on any
 * error) it returns no centre: the import goes on and the referent places the network.
 */
export async function fetchCentres(
  fetchFn: typeof fetch = fetch,
  log: (message: string) => void = console.warn,
): Promise<Centres> {
  const centres: Centres = new Map();
  try {
    const res = await fetchFn(GEO_API_URL, {
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const list = (await res.json()) as {
      code: string;
      centre?: { coordinates?: [number, number] };
    }[];
    for (const { code, centre } of list) {
      const [lon, lat] = centre?.coordinates ?? [];
      if (
        typeof lon === 'number' &&
        typeof lat === 'number' &&
        Number.isFinite(lon + lat)
      ) {
        centres.set(code, [lon, lat]);
      }
    }
  } catch (e) {
    log(
      `Positions ignorées (${(e as Error).message}) : les communes n'ont pas de position.`,
    );
  }
  return centres;
}

/** The part of PrismaClient used here, so that a test can give a fake. */
export interface RawExecutor {
  $executeRaw(
    query: TemplateStringsArray,
    ...values: unknown[]
  ): PromiseLike<number>;
}

export const BATCH_SIZE = 5000;

/**
 * Inserts the communes, or updates the ones that exist (same code): running it twice
 * gives the same table. A commune without a new position keeps the old one.
 */
export async function upsertCommunes(
  db: RawExecutor,
  rows: CommuneRow[],
): Promise<void> {
  // No transaction: after an error the table is half loaded, and running it again finishes it.
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const b = rows.slice(i, i + BATCH_SIZE);
    await db.$executeRaw`
      INSERT INTO "Commune" ("code", "name", "department", "regionId", "latitude", "longitude")
      SELECT * FROM unnest(
        ${b.map((r) => r.code)}::text[],
        ${b.map((r) => r.name)}::text[],
        ${b.map((r) => r.department)}::text[],
        ${b.map((r) => r.regionId)}::int[],
        ${b.map((r) => r.latitude)}::float8[],
        ${b.map((r) => r.longitude)}::float8[]
      )
      ON CONFLICT ("code") DO UPDATE SET
        "name" = EXCLUDED."name",
        "department" = EXCLUDED."department",
        "regionId" = EXCLUDED."regionId",
        "latitude" = COALESCE(EXCLUDED."latitude", "Commune"."latitude"),
        "longitude" = COALESCE(EXCLUDED."longitude", "Commune"."longitude")`;
  }
}

/**
 * Gives the centre of its commune to every network that has no position (#384). A position that
 * is already written is never touched. Returns the number of networks placed.
 */
export async function placeNetworks(db: RawExecutor): Promise<number> {
  return db.$executeRaw`
    UPDATE "Network" n
    SET "latitude" = c."latitude", "longitude" = c."longitude"
    FROM "Commune" c
    WHERE n."communeId" = c."id"
      AND (n."latitude" IS NULL OR n."longitude" IS NULL)
      AND c."latitude" IS NOT NULL
      AND c."longitude" IS NOT NULL`;
}
