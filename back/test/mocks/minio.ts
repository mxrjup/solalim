// Fake MinIO client for unit tests: no network call.
// The real package is not loaded (one of its dependencies is an ES module).
export class Client {
  bucketExists = jest.fn();
  makeBucket = jest.fn();
  setBucketPolicy = jest.fn();
  putObject = jest.fn();
  removeObject = jest.fn();
  listObjectsV2 = jest.fn();
}
