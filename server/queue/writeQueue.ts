import crypto from 'node:crypto';

export type WriteJobStatus = 'queued' | 'processing' | 'completed' | 'failed';

export interface WriteJob<T = unknown> {
  id: string;
  tenantId: string;
  action: string;
  status: WriteJobStatus;
  createdAt: string;
  completedAt?: string;
  result?: T;
  error?: string;
  latencyMs?: number;
}

interface InternalTask<T> {
  job: WriteJob<T>;
  handler: () => Promise<T> | T;
}

export class AsyncWriteQueue {
  private queue: InternalTask<unknown>[] = [];
  private jobs = new Map<string, WriteJob<unknown>>();
  private activeCount = 0;
  private concurrency: number;
  private maxRetainedJobs: number;

  constructor(concurrency = 4, maxRetainedJobs = 250) {
    this.concurrency = concurrency;
    this.maxRetainedJobs = maxRetainedJobs;
  }

  enqueue<T>(
    tenantId: string,
    action: string,
    handler: () => Promise<T> | T
  ): WriteJob<T> {
    const job: WriteJob<T> = {
      id: `job_${crypto.randomUUID().slice(0, 12)}`,
      tenantId,
      action,
      status: 'queued',
      createdAt: new Date().toISOString(),
    };

    if (this.jobs.size >= this.maxRetainedJobs) {
      const oldest = this.jobs.keys().next().value;
      if (oldest !== undefined) this.jobs.delete(oldest);
    }

    this.jobs.set(job.id, job);
    this.queue.push({ job, handler });
    this.scheduleNext();
    return { ...job };
  }

  private scheduleNext(): void {
    while (this.activeCount < this.concurrency && this.queue.length > 0) {
      const item = this.queue.shift();
      if (!item) break;
      this.activeCount += 1;
      void this.executeTask(item);
    }
  }

  private async executeTask(item: InternalTask<unknown>): Promise<void> {
    const start = performance.now();
    item.job.status = 'processing';
    try {
      const result = await item.handler();
      item.job.status = 'completed';
      item.job.result = result;
      item.job.completedAt = new Date().toISOString();
      item.job.latencyMs = Number((performance.now() - start).toFixed(2));
    } catch (err) {
      item.job.status = 'failed';
      item.job.error = err instanceof Error ? err.message : 'Write task failed';
      item.job.completedAt = new Date().toISOString();
      item.job.latencyMs = Number((performance.now() - start).toFixed(2));
    } finally {
      this.activeCount -= 1;
      this.scheduleNext();
    }
  }

  getJob(tenantId: string, jobId: string): WriteJob<unknown> | null {
    const job = this.jobs.get(jobId);
    if (!job || job.tenantId !== tenantId) return null;
    return { ...job };
  }

  async flush(): Promise<void> {
    while (this.activeCount > 0 || this.queue.length > 0) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  getMetrics() {
    let completed = 0;
    let failed = 0;
    let queued = 0;
    let processing = 0;
    for (const j of this.jobs.values()) {
      if (j.status === 'completed') completed += 1;
      else if (j.status === 'failed') failed += 1;
      else if (j.status === 'processing') processing += 1;
      else queued += 1;
    }
    return { completed, failed, queued, processing, totalTracked: this.jobs.size };
  }
}
