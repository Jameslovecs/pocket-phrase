import { describe, expect, it, vi, afterEach } from 'vitest';
import { chooseInputPack, voicePack, senseVoicePack, accurateVoicePack, streamingChinesePack, fastEnglishPack, installedPacks, packFiles } from '../src/packs';

afterEach(() => vi.unstubAllGlobals());
describe('offline recognition selection and readiness', () => {
  it('selects supported models by language and honors a deliberate compact choice', () => {
    const all = [voicePack.id, senseVoicePack.id, accurateVoicePack.id];
    expect(chooseInputPack('zh', all)?.id).toBe(senseVoicePack.id);
    expect(chooseInputPack('en', all)?.id).toBe(senseVoicePack.id);
    expect(chooseInputPack('es', all)?.id).toBe(voicePack.id);
    expect(chooseInputPack('es', [senseVoicePack.id])).toBeUndefined();
    expect(chooseInputPack('es', [accurateVoicePack.id])?.id).toBe(accurateVoicePack.id);
    expect(chooseInputPack('es', all, accurateVoicePack.id)?.id).toBe(accurateVoicePack.id);
    expect(chooseInputPack('es', all, senseVoicePack.id)?.id).toBe(voicePack.id);
    expect(chooseInputPack('zh', all, voicePack.id)?.id).toBe(voicePack.id);
    expect(chooseInputPack('zh', [voicePack.id])?.id).toBe(voicePack.id);
    const fast = [...all, streamingChinesePack.id, fastEnglishPack.id];
    expect(chooseInputPack('zh', fast)?.id).toBe(streamingChinesePack.id);
    expect(chooseInputPack('en', fast)?.id).toBe(fastEnglishPack.id);
    expect(chooseInputPack('zh', fast, senseVoicePack.id)?.id).toBe(senseVoicePack.id);
  });
  it('detects a missing model file without reading any large response bodies', async () => {
    vi.stubGlobal('location', { origin: 'https://example.test' });
    const urls = packFiles(voicePack).map(f => new Request(`https://example.test/models/${voicePack.id}/${voicePack.revision}/${f.name}`));
    const match = vi.fn(() => { throw Error('Readiness must not read model bodies'); });
    vi.stubGlobal('caches', { open: async () => ({ keys: async () => urls, match }) });
    expect(await installedPacks()).toEqual([voicePack.id]);
    urls.pop();
    expect(await installedPacks()).toEqual([]);
    expect(match).not.toHaveBeenCalled();
  });
});
