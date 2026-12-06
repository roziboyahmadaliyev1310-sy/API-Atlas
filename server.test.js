import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { after, before, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
let backend;
let origin;

before(async () => {
    const portProbe = createServer();
    await new Promise((resolve, reject) => {
        portProbe.once('error', reject);
        portProbe.listen(0, '127.0.0.1', resolve);
    });
    const { port } = portProbe.address();
    await new Promise((resolve, reject) => {
        portProbe.close((error) => error ? reject(error) : resolve());
    });

    origin = `http://127.0.0.1:${port}`;
    backend = spawn(process.execPath, ['server.js'], {
        cwd: root,
        env: { ...process.env, PORT: String(port) },
        stdio: 'ignore'
    });

    for (let attempt = 0; attempt < 30; attempt += 1) {
        if (backend.exitCode !== null) throw new Error(`Backend exited with code ${backend.exitCode}.`);
        try {
            const response = await fetch(`${origin}/api/config`);
            if (response.ok) return;
        } catch {
            await new Promise((resolve) => setTimeout(resolve, 100));
        }
    }
    throw new Error('Backend did not start in time.');
});

after(() => {
    backend?.kill();
});

test('serves the app and backend configuration', async () => {
    const home = await fetch(origin);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /API ATLAS/);

    const configResponse = await fetch(`${origin}/api/config`);
    assert.equal(configResponse.status, 200);
    assert.equal(typeof (await configResponse.json()).tmdbConfigured, 'boolean');
});

test('rejects unknown API routes and query parameters', async () => {
    const unknownRoute = await fetch(`${origin}/api/unknown`);
    assert.equal(unknownRoute.status, 404);

    const invalidQuery = await fetch(`${origin}/api/geocoding/search?unexpected=value`);
    assert.equal(invalidQuery.status, 400);
});

test('does not expose hidden files', async () => {
    const response = await fetch(`${origin}/.env.example`);
    assert.equal(response.status, 404);
});
