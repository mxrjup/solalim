// Faux client MinIO pour les tests unitaires : aucun appel reseau.
// Le vrai paquet n'est pas charge (une de ses dependances est un module ESM).
export class Client {
  bucketExists = jest.fn();
  makeBucket = jest.fn();
  setBucketPolicy = jest.fn();
  listBuckets = jest.fn();
  putObject = jest.fn();
  removeObject = jest.fn();
}
