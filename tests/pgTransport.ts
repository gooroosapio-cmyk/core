import pg from 'pg';
import type { OutboxOp, PushResult, ServerRow } from '../src/core/types';
import { classifyError, toWire, TransportError, type Transport } from '../src/sync/transport';

/** Transport de test : appelle les vraies fonctions SQL byk_push/byk_pull sous le rôle authenticated. */
export class PgTransport implements Transport {
  public failNextAfterCommit = false; // simule un accusé perdu (le serveur a appliqué, le client n'a rien reçu)
  public offline = false;
  constructor(private pool: pg.Pool, private userId: string) {}

  private async run<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
    if (this.offline) throw new TransportError('Failed to fetch', 'network');
    const c = await this.pool.connect();
    try {
      await c.query('begin');
      await c.query('set local role authenticated');
      await c.query("select set_config('request.jwt.claim.sub', $1, true)", [this.userId]);
      const r = await fn(c);
      await c.query('commit');
      return r;
    } catch (e) {
      await c.query('rollback').catch(() => {});
      const msg = (e as Error).message;
      throw new TransportError(msg, classifyError(msg));
    } finally {
      c.release();
    }
  }

  async push(ops: OutboxOp[]): Promise<PushResult[]> {
    const res = await this.run(async (c) => {
      const r = await c.query('select public.byk_push($1::jsonb) as r', [JSON.stringify(ops.map(toWire))]);
      return r.rows[0].r.results as PushResult[];
    });
    if (this.failNextAfterCommit) { this.failNextAfterCommit = false; throw new TransportError('connexion coupée', 'network'); }
    return res;
  }

  async pull(since: number, max: number): Promise<ServerRow[]> {
    return this.run(async (c) => (await c.query('select * from public.byk_pull($1, $2)', [since, max])).rows as ServerRow[]);
  }
}
