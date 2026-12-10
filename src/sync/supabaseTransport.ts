import type { SupabaseClient } from '@supabase/supabase-js';
import type { OutboxOp, PushResult, ServerRow } from '../core/types';
import { classifyError, toWire, TransportError, type Transport } from './transport';

export class SupabaseTransport implements Transport {
  constructor(private sb: SupabaseClient) {}

  private wrap(e: unknown, status?: number): never {
    const msg = (e as { message?: string })?.message ?? String(e);
    if (e instanceof TypeError || /fetch|network|load failed/i.test(msg)) throw new TransportError(msg, 'network');
    throw new TransportError(msg, classifyError(msg, status));
  }

  async push(ops: OutboxOp[]): Promise<PushResult[]> {
    try {
      const { data, error, status } = await this.sb.rpc('byk_push', { ops: ops.map(toWire) });
      if (error) this.wrap(error, status);
      return (data as { results: PushResult[] }).results;
    } catch (e) {
      if (e instanceof TransportError) throw e;
      this.wrap(e);
    }
  }

  async pull(since: number, max: number): Promise<ServerRow[]> {
    try {
      const { data, error, status } = await this.sb.rpc('byk_pull', { since, max_rows: max });
      if (error) this.wrap(error, status);
      return (data ?? []) as ServerRow[];
    } catch (e) {
      if (e instanceof TransportError) throw e;
      this.wrap(e);
    }
  }
}
