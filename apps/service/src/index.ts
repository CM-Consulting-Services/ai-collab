import { buildApp } from './app.js';
import { InMemorySessionRepository, InMemoryArtifactRepository } from './repository/index.js';

const sessionRepo = new InMemorySessionRepository();
const artifactRepo = new InMemoryArtifactRepository();

const app = await buildApp({ sessionRepo, artifactRepo, logger: true });

app.listen({ port: 3333, host: '127.0.0.1' })
  .then(() => {
    console.log('service listening on http://localhost:3333');
  })
  .catch((err: unknown) => {
    app.log.error(err);
    process.exit(1);
  });
