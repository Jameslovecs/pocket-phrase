import { describe, expect, it } from 'vitest';
import { outputPreferences } from '../src/speech';
import { wavBytes, chineseSpeechText } from '../src/localAudio';
describe('offline audio compatibility', () => {
  it('preserves existing playback preferences while rejecting invalid values', () => {
    expect(outputPreferences({ enabled: false, voices: { en: 'old-en', es: 9 } })).toEqual({ enabled: false, slow: false, voices: { en: 'old-en', es: '', zh: '' } });
    expect(outputPreferences(null).enabled).toBe(true);
  });
  it('creates portable mono PCM16 audio without changing duration or polarity', () => {
    const pcm = Float32Array.from({ length: 16000 }, (_, i) => 0.6 * Math.sin(i * Math.PI / 8));
    const buffer = wavBytes(pcm, 16000), view = new DataView(buffer);
    expect(new TextDecoder().decode(new Uint8Array(buffer, 0, 4))).toBe('RIFF');
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(16000);
    expect(view.getUint32(40, true)).toBe(32000);
    expect(view.getInt16(52, true) / 32767).toBeCloseTo(.6, 4);
    expect(view.getInt16(68, true) / 32767).toBeCloseTo(-.6, 4);
  });
  it('does not drop numeric amounts, times, phone digits or leading zeros in Chinese audio', () => {
    expect(chineseSpeechText('价格是150.50元，优惠10%。')).toBe('价格是一百五十点五零元，优惠百分之十。');
    expect(chineseSpeechText('16:30出发，305号房。')).toBe('十六点三十分出发，三百零五号房。');
    expect(chineseSpeechText('$12，€20，电话0123456。')).toBe('十二美元，二十欧元，电话零一二三四五六。');
    expect(chineseSpeechText('总数10001和10000')).toBe('总数一万零一和一万');
  });
});
