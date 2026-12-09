import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { warmTranscription, transcribe, stopTranscription } from '../src/voice';
class TestWorker {
  static instances: TestWorker[] = [];
  messages: any[] = [];
  terminated = false;
  onmessage?: (event: { data: any }) => void;
  onerror?: () => void;
  constructor() { TestWorker.instances.push(this); }
  postMessage(message: any) { this.messages.push(message); }
  terminate() { this.terminated = true; }
  finish(text: string) { this.onmessage?.({ data: { id: this.messages.at(-1).id, type: 'result', text } }); }
}
beforeEach(() => {
  vi.useFakeTimers(); TestWorker.instances = [];
  vi.stubGlobal('Worker', TestWorker); vi.stubGlobal('location', { origin: 'https://example.test' });
});
afterEach(() => { stopTranscription(); vi.useRealTimers(); vi.unstubAllGlobals(); });
it('reuses a prepared engine across turns and unloads it only after idle time', async () => {
  warmTranscription('voice');
  const engine = TestWorker.instances[0];
  const first = transcribe(new Float32Array(16000), 'zh', vi.fn());
  engine.onmessage?.({ data: { id: 0, type: 'ready' } });
  engine.finish('你好'); await expect(first).resolves.toBe('你好');
  await vi.advanceTimersByTimeAsync(45000);
  const second = transcribe(new Float32Array(16000), 'en', vi.fn());
  expect(TestWorker.instances).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(60000);
  expect(engine.terminated).toBe(false);
  engine.finish('Hello'); await expect(second).resolves.toBe('Hello');
  await vi.advanceTimersByTimeAsync(60000);
  expect(engine.terminated).toBe(true);
});
it('a cancelled worker cannot resolve or terminate the following turn', async () => {
  const first = transcribe(new Float32Array(16000), 'zh', vi.fn());
  const old = TestWorker.instances[0];
  const rejected = expect(first).rejects.toThrow('cancelled');
  stopTranscription(); await rejected;
  const second = transcribe(new Float32Array(16000), 'en', vi.fn());
  const current = TestWorker.instances[1];
  old.finish('Stale words'); old.onerror?.();
  expect(current.terminated).toBe(false);
  current.finish('Current words'); await expect(second).resolves.toBe('Current words');
});
