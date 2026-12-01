import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Knex } from 'knex';
import { assertBibleQuestionsSchema, BIBLE_QUESTIONS_SCHEMA, openBibleQuestionsDb } from './bibleQuestionsQueries';

export interface BibleQuestionRelease {
    schema_version: number;
    version: number;
    size: number;
    sha256: string;
}

const maxBytes = 10 * 1024 * 1024;
const versionFilename = /^([1-9]\d*)\.db$/;

interface InstalledLibrary {
    db: Knex;
    version: number;
}

async function openLibrary(filename: string, expectedVersion?: number): Promise<InstalledLibrary> {
    const db = openBibleQuestionsDb(filename);
    try {
        await assertBibleQuestionsSchema(db);
        const row = await db('metadata').where({ key: 'content_version' }).first('value');
        const version = Number(row?.value);
        if (!Number.isSafeInteger(version) || version < 0 || (expectedVersion !== undefined && version !== expectedVersion)) {
            throw new Error('Bible Questions version does not match.');
        }
        const checks: { quick_check: string }[] = await db.raw('PRAGMA quick_check');
        if (checks.length !== 1 || checks[0].quick_check !== 'ok') {
            throw new Error('Bible Questions database failed its integrity check.');
        }
        await db('questions').select('id', 'question', 'category').limit(0);
        await db('answers').select('id', 'question_id', 'answer', 'type', 'position').limit(0);
        await db('answer_references').select('id', 'answer_id', 'title', 'url', 'position').limit(0);
        return { db, version };
    } catch (error) {
        await db.destroy();
        throw error;
    }
}

export class BibleQuestionLibrary {
    private pending = Promise.resolve();
    private active?: InstalledLibrary;

    constructor(private readonly bundled: string, private readonly directory: string) {}

    private serialize<T>(operation: () => Promise<T>): Promise<T> {
        const result = this.pending.then(operation);
        this.pending = result.then(() => undefined, () => undefined);
        return result;
    }

    private async versions(): Promise<number[]> {
        const files = await readdir(this.directory).catch((error: NodeJS.ErrnoException) => {
            if (error.code !== 'ENOENT') throw error;
            return [];
        });
        return files.map(file => Number(versionFilename.exec(file)?.[1]))
            .filter(Number.isSafeInteger).sort((a, b) => b - a);
    }

    private filename(version: number): string {
        return path.join(this.directory, `${version}.db`);
    }

    private async open(): Promise<InstalledLibrary> {
        if (this.active) return this.active;
        const bundled = await openLibrary(this.bundled);
        try {
            for (const version of await this.versions()) {
                if (version <= bundled.version) break;
                try {
                    this.active = await openLibrary(this.filename(version), version);
                    return this.active;
                } catch {
                    // Fall back to the previous usable file or the shipped library.
                }
            }
            this.active = bundled;
            return bundled;
        } finally {
            if (this.active !== bundled) await bundled.db.destroy();
        }
    }

    read<T>(query: (db: Knex) => Promise<T>): Promise<T> {
        return this.serialize(async () => query((await this.open()).db));
    }

    version(): Promise<number> {
        return this.serialize(async () => (await this.open()).version);
    }

    install(release: BibleQuestionRelease, bytes: Uint8Array): Promise<number> {
        if (release?.schema_version !== BIBLE_QUESTIONS_SCHEMA ||
            !Number.isSafeInteger(release.version) || release.version <= 0 ||
            !Number.isSafeInteger(release.size) || release.size <= 0 || release.size > maxBytes ||
            typeof release.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(release.sha256) ||
            !(bytes instanceof Uint8Array) || bytes.byteLength !== release.size ||
            createHash('sha256').update(bytes).digest('hex') !== release.sha256) {
            return Promise.reject(new Error('Bible Questions download did not verify.'));
        }
        return this.serialize(async () => {
            const previous = await this.open();
            if (release.version <= previous.version) return previous.version;
            await mkdir(this.directory, { recursive: true });
            const file = this.filename(release.version);
            const staged = path.join(this.directory, `${randomUUID()}.tmp`);
            try {
                await writeFile(staged, bytes, { flag: 'wx' });
                const verified = await openLibrary(staged, release.version);
                await verified.db.destroy();
                // A file at this newer version may be a damaged copy from an earlier session.
                await rm(file, { force: true });
                await rename(staged, file);
                this.active = await openLibrary(file, release.version);
            } finally {
                await rm(staged, { force: true }).catch(() => undefined);
            }
            await previous.db.destroy();
            await this.prune(previous.version).catch(() => undefined);
            return this.active.version;
        });
    }

    private async prune(previousVersion: number): Promise<void> {
        for (const version of await this.versions()) {
            if (version < previousVersion) await rm(this.filename(version), { force: true });
        }
    }

    close(): Promise<void> {
        return this.serialize(async () => {
            const active = this.active;
            this.active = undefined;
            await active?.db.destroy();
        });
    }
}
