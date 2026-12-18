// Fictional test data (R19): invented names, example.org addresses, real communes (INSEE codes).
// Meant to be read by Sabine: change the names here, then run npm run seed again.

/** Regions opened to Solalim in the test data: Occitanie, Nouvelle-Aquitaine, Auvergne-Rhône-Alpes. */
export const OPEN_REGIONS = ['76', '75', '84'] as const;

export const NATIONAL_ADMIN = {
  email: 'admin.national@example.org',
  firstName: 'Camille',
  lastName: 'Durand',
};

/** One regional admin per open region. */
export const REGIONAL_ADMINS = [
  {
    region: '76',
    email: 'admin.occitanie@example.org',
    firstName: 'Nadia',
    lastName: 'Benali',
  },
  {
    region: '75',
    email: 'admin.nouvelle-aquitaine@example.org',
    firstName: 'Julien',
    lastName: 'Moreau',
  },
  {
    region: '84',
    email: 'admin.auvergne-rhone-alpes@example.org',
    firstName: 'Élodie',
    lastName: 'Garnier',
  },
];

export interface SeedNetwork {
  name: string;
  shortDescription: string;
  /** INSEE code of the commune. */
  commune: string;
  /** Referent of the network, if any (20 of the 25 networks have one). */
  referent?: { firstName: string; lastName: string };
}

const n = (
  name: string,
  commune: string,
  shortDescription: string,
  referent?: [string, string],
): SeedNetwork => ({
  name,
  commune,
  shortDescription,
  referent: referent && { firstName: referent[0], lastName: referent[1] },
});

export const NETWORKS: SeedNetwork[] = [
  // Occitanie (76)
  n('Paniers du Lez', '34172', 'Légumes de saison, retrait le jeudi soir.', [
    'Marie',
    'Lefèvre',
  ]),
  n(
    'Jardins de la Garonne',
    '31555',
    'Maraîchers et boulangers autour de Toulouse.',
    ['Thomas', 'Roux'],
  ),
  n(
    'Coteaux du Tarn',
    '81004',
    'Fruits, légumes et œufs, distribution le mardi.',
    ['Sophie', 'Fabre'],
  ),
  n('Fruits du Quercy', '46042', 'Fruits de verger et miel.', [
    'Lucas',
    'Blanc',
  ]),
  n('Panier des Causses', '12145', 'Fromages, viande et légumes des Causses.', [
    'Hélène',
    'Vidal',
  ]),
  n(
    'Terres du Roussillon',
    '66136',
    'Agrumes, légumes et vin, retrait le samedi.',
    ['Antoine', 'Serre'],
  ),
  n(
    'Circuit court nîmois',
    '30189',
    'Producteurs du Gard, commande en ligne.',
    ['Inès', 'Cazal'],
  ),
  n('Paniers de la Cité', '11069', 'Légumes et pain au levain.'),
  n('Terres du Gers', '32013', 'Volailles, céréales et légumes du Gers.'),
  n("Jardins de l'Étang", '34301', 'Légumes, huîtres et pêche locale.'),
  // Nouvelle-Aquitaine (75)
  n(
    'Panier girondin',
    '33063',
    'Maraîchers de la Gironde, retrait le mercredi.',
    ['Clara', 'Dupuy'],
  ),
  n('Jardins du Limousin', '87085', 'Viande bovine, pommes et légumes.', [
    'Paul',
    'Chastaing',
  ]),
  n('Poitou en direct', '86194', 'Légumes, chèvre et miel.', [
    'Léa',
    'Mercier',
  ]),
  n('Périgord gourmand', '24322', 'Noix, fraises et canards gras.', [
    'Nicolas',
    'Lasserre',
  ]),
  n("Vallée de l'Agenais", '47001', 'Pruneaux, tomates et fraises.', [
    'Manon',
    'Bordes',
  ]),
  n('Béarn paysan', '64445', 'Fromages de brebis, maïs et légumes.', [
    'Pierre',
    'Larrieu',
  ]),
  n('Charente fermière', '16015', 'Légumes, céréales et miel.'),
  n('Deux-Sèvres solidaires', '79191', 'Légumes bio et fromages de chèvre.'),
  // Auvergne-Rhône-Alpes (84)
  n(
    'Lyon en circuit court',
    '69123',
    'Maraîchers du Rhône, retrait le vendredi.',
    ['Julie', 'Perrin'],
  ),
  n('Paniers du Grésivaudan', '38185', 'Légumes, noix et fromages.', [
    'Maxime',
    'Gaillard',
  ]),
  n("Limagne d'ici", '63113', 'Céréales, légumes et lentilles.', [
    'Camille',
    'Chabrier',
  ]),
  n('Lac et montagne', '74010', 'Reblochon, légumes et miel.', [
    'Romain',
    'Collomb',
  ]),
  n('Loire fermière', '42218', 'Viande, légumes et produits laitiers.', [
    'Anaïs',
    'Ferrand',
  ]),
  n('Savoie paysanne', '73065', 'Fromages, pommes et pain.', [
    'Karim',
    'Mansouri',
  ]),
  n('Velay vert', '43157', 'Lentilles vertes, viande et légumes.', [
    'Laure',
    'Chapuis',
  ]),
];

/** Referents get the same email pattern: first name.last name, no accent, example.org. */
export const referentEmail = (r: { firstName: string; lastName: string }) =>
  `${r.firstName}.${r.lastName}@example.org`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
