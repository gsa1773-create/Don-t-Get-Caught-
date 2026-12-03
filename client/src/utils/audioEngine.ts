export type BgmTrackId = 'heartbeat' | 'spy' | 'chase';

export interface BgmTrackInfo {
  id: BgmTrackId;
  label: string;
}

export const BGM_TRACKS: BgmTrackInfo[] = [
  { id: 'heartbeat', label: '심장박동 & 초침 서스펜스' },
  { id: 'spy', label: '첩보 영화 스파이 리듬' },
  { id: 'chase', label: '일렉트로닉 추격전 비트' },
];

/**
 * 100% Web Audio API 기반 신디사이저 & 효과음 엔진
 * - 마스터 GainNode로 BGM/효과음 볼륨 실시간 부드러운 조절
 * - 3종 긴장감 BGM 랜덤 선택 (직전 곡 제외 우선)
 * - 모바일용 선명한 고출력 기계식 카메라 셔터음('찰칵!')
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private isBgmRunning = false;
  private lastTrackId: BgmTrackId | null = null;
  private currentTrack: BgmTrackInfo | null = null;

  private volume = 0.85; // 0.0 ~ 1.0
  private isMuted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-10, ctx.currentTime);
      compressor.knee.setValueAtTime(14, ctx.currentTime);
      compressor.ratio.setValueAtTime(8, ctx.currentTime);
      compressor.attack.setValueAtTime(0.002, ctx.currentTime);
      compressor.release.setValueAtTime(0.12, ctx.currentTime);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(
        this.isMuted ? 0 : this.volume,
        ctx.currentTime
      );

      masterGain.connect(compressor);
      compressor.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.compressor = compressor;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const effective = this.isMuted ? 0 : this.volume;
    const now = this.ctx.currentTime;
    // 부드러운 실시간 볼륨 전환 (팝 노이즈 방지)
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(effective, now, 0.02);
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0.0001;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.015);
    } catch {
      // ignore
    }
  }

  public setVolume(nextVolume: number): void {
    const clamped = Math.max(0, Math.min(1, Number(nextVolume) || 0));
    this.volume = clamped;
    if (clamped > 0 && this.isMuted) {
      this.isMuted = false;
    } else if (clamped === 0) {
      this.isMuted = true;
    }
    this.ensureContext();
    this.applyMasterGain();
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    this.ensureContext();
    this.applyMasterGain();
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public getCurrentTrack(): BgmTrackInfo | null {
    return this.currentTrack;
  }

  /**
   * 3, 2, 1 카운트다운 비프음 (마스터 GainNode 연동)
   */
  public playCountdownBeep(count: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const freqMap: Record<number, number> = { 3: 523.25, 2: 659.25, 1: 783.99 };
    const freq = freqMap[count] || 587.33;

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + 0.22);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.38, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.29);
  }

  /**
   * 게임 시작 팡파레 (마스터 GainNode 연동)
   */
  public playStartFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const t = now + i * 0.055;

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2600, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  /**
   * 3종 긴장감 BGM 중 직전 라운드와 다른 곡을 우선 랜덤 선택하여 재생
   */
  public startRandomTensionBgm(
    getUrgencyLevel?: () => number
  ): BgmTrackInfo {
    this.stopTensionBgm();

    const candidates = BGM_TRACKS.filter((t) => t.id !== this.lastTrackId);
    const pool = candidates.length > 0 ? candidates : BGM_TRACKS;
    const chosen = pool[Math.floor(Math.random() * pool.length)];

    this.lastTrackId = chosen.id;
    this.currentTrack = chosen;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return chosen;

    this.isBgmRunning = true;
    this.bgmStep = 0;

    if (chosen.id === 'heartbeat') {
      this.runHeartbeatTrack(getUrgencyLevel);
    } else if (chosen.id === 'spy') {
      this.runSpyTrack(getUrgencyLevel);
    } else {
      this.runChaseTrack(getUrgencyLevel);
    }

    return chosen;
  }

  /**
   * 트랙 1: 심장 박동 베이스 + 째깍거리는 시계 초침 서스펜스 비트
   */
  private runHeartbeatTrack(getUrgencyLevel?: () => number): void {
    const droneNotes = [55.0, 55.0, 58.27, 55.0]; // A1 - Bb1 서스펜스 반음 긴장

    const tick = () => {
      if (!this.isBgmRunning) return;
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain) return;

      const urgency = getUrgencyLevel ? getUrgencyLevel() : 0;
      const step = this.bgmStep % 16;
      const now = ctx.currentTime;

      // 1) 2단 심장박동 (Lub - Dub)
      const isLub = step === 0 || step === 8 || (urgency >= 2 && (step === 4 || step === 12));
      const isDub = step === 2 || step === 10 || (urgency >= 2 && (step === 6 || step === 14));

      if (isLub || isDub) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(isLub ? 118 : 96, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.14);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(isLub ? 0.5 : 0.36, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.19);
      }

      // 2) 선명한 시계 초침 (틱 - 톡)
      if (step % 2 === 0 || urgency >= 1) {
        const isTick = step % 4 === 0;
        const clickOsc = ctx.createOscillator();
        const clickGain = ctx.createGain();
        const hp = ctx.createBiquadFilter();

        clickOsc.type = 'triangle';
        clickOsc.frequency.setValueAtTime(isTick ? 3400 : 2500, now);
        clickOsc.frequency.exponentialRampToValueAtTime(900, now + 0.025);

        hp.type = 'highpass';
        hp.frequency.setValueAtTime(1600, now);

        clickGain.gain.setValueAtTime(isTick ? 0.22 : 0.14, now);
        clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

        clickOsc.connect(hp);
        hp.connect(clickGain);
        clickGain.connect(this.masterGain);
        clickOsc.start(now);
        clickOsc.stop(now + 0.035);
      }

      // 3) 서스펜스 저음 스트링/신스 펄스
      if (step % 4 === 0) {
        const barIdx = Math.floor(this.bgmStep / 16) % droneNotes.length;
        const baseFreq = droneNotes[barIdx] * (urgency >= 2 ? 1.122 : urgency >= 1 ? 1.059 : 1);
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(baseFreq * 2, now);

        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(480 + urgency * 240, now);
        lp.frequency.exponentialRampToValueAtTime(180, now + 0.35);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

        osc.connect(lp);
        lp.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.4);
      }

      // 4) 긴장감 고조 하이 핑 (막판)
      if (urgency >= 1 && (step === 6 || step === 14)) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(urgency >= 2 ? 1318.5 : 1046.5, now);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.15);
      }

      this.bgmStep += 1;
      const stepMs = urgency >= 2 ? 96 : urgency >= 1 ? 112 : 130;
      this.bgmTimer = window.setTimeout(tick, stepMs);
    };

    tick();
  }

  /**
   * 트랙 2: 첩보 영화(미션 임파서블풍) 5박 변박 스파이 신스 리듬
   */
  private runSpyTrack(getUrgencyLevel?: () => number): void {
    // 10-스텝 변박 (3 + 3 + 2 + 2) 클래식 스파이 리프 느낌
    const spyBassA = [164.81, 0, 0, 164.81, 0, 0, 196.0, 0, 220.0, 0]; // E3, E3, G3, A3
    const spyBassB = [164.81, 0, 0, 164.81, 0, 0, 146.83, 0, 155.56, 0]; // E3, E3, D3, D#3
    const spyStab = [0, 0, 659.25, 0, 0, 622.25, 0, 587.33, 0, 0];

    const tick = () => {
      if (!this.isBgmRunning) return;
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain) return;

      const urgency = getUrgencyLevel ? getUrgencyLevel() : 0;
      const step = this.bgmStep % 20;
      const phraseStep = step % 10;
      const now = ctx.currentTime;
      const pitchMult = urgency >= 2 ? 1.122 : urgency >= 1 ? 1.059 : 1;

      // 1) 스파이 베이스 리프 (묵직한 스타카토)
      const bassNote = step < 10 ? spyBassA[phraseStep] : spyBassB[phraseStep];
      if (bassNote > 0) {
        const osc = ctx.createOscillator();
        const sub = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        sub.type = 'triangle';
        osc.frequency.setValueAtTime(bassNote * pitchMult, now);
        sub.frequency.setValueAtTime((bassNote / 2) * pitchMult, now);

        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1150 + urgency * 350, now);
        lp.frequency.exponentialRampToValueAtTime(280, now + 0.16);

        gain.gain.setValueAtTime(0.24, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

        osc.connect(lp);
        sub.connect(lp);
        lp.connect(gain);
        gain.connect(this.masterGain);

        osc.start(now);
        sub.start(now);
        osc.stop(now + 0.18);
        sub.stop(now + 0.18);
      }

      // 2) 스파이 드럼 (3+3+2+2 악센트 킥 + 스네어 셰이커)
      if (phraseStep === 0 || phraseStep === 3 || phraseStep === 6) {
        const kick = ctx.createOscillator();
        const kg = ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(155, now);
        kick.frequency.exponentialRampToValueAtTime(44, now + 0.09);
        kg.gain.setValueAtTime(0.32, now);
        kg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        kick.connect(kg);
        kg.connect(this.masterGain);
        kick.start(now);
        kick.stop(now + 0.12);
      }

      // 날카로운 림샷/스네어 셰이커
      const noise = ctx.createBufferSource();
      noise.buffer = this.getNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      const ng = ctx.createGain();
      const isAccent = phraseStep === 8 || phraseStep === 4;
      bp.type = isAccent ? 'bandpass' : 'highpass';
      bp.frequency.setValueAtTime(isAccent ? 2200 : 7000, now);
      ng.gain.setValueAtTime(isAccent ? 0.16 : 0.055, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + (isAccent ? 0.07 : 0.03));
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 0.08);

      // 3) 긴박한 브라스/신스 스탭
      const stabFreq = spyStab[phraseStep];
      if (stabFreq > 0 && (this.bgmStep >= 10 || urgency >= 1)) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const lp = ctx.createBiquadFilter();
        osc.type = 'square';
        osc.frequency.setValueAtTime(stabFreq * pitchMult, now);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(2100, now);
        gain.gain.setValueAtTime(0.085, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.connect(lp);
        lp.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.12);
      }

      this.bgmStep += 1;
      const stepMs = urgency >= 2 ? 98 : urgency >= 1 ? 110 : 124;
      this.bgmTimer = window.setTimeout(tick, stepMs);
    };

    tick();
  }

  /**
   * 트랙 3: 추격전 느낌의 고조되는 일렉트로닉 텐션 비트
   */
  private runChaseTrack(getUrgencyLevel?: () => number): void {
    const bassPattern = [
      110.0, 110.0, 220.0, 110.0, 130.81, 110.0, 196.0, 110.0,
      146.83, 146.83, 293.66, 130.81, 123.47, 110.0, 103.83, 110.0,
    ];
    const leadPattern = [
      440.0, 0, 523.25, 0, 587.33, 523.25, 440.0, 392.0,
      440.0, 0, 659.25, 0, 587.33, 523.25, 493.88, 0,
    ];

    const tick = () => {
      if (!this.isBgmRunning) return;
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain) return;

      const urgency = getUrgencyLevel ? getUrgencyLevel() : 0;
      const step = this.bgmStep % 16;
      const now = ctx.currentTime;
      const pitchMult = urgency >= 2 ? 1.122 : urgency >= 1 ? 1.059 : 1;

      // 1) 4-on-the-floor 펀치 킥
      if (step % 4 === 0 || (urgency >= 2 && step % 2 === 0)) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(40, now + 0.1);
        gain.gain.setValueAtTime(0.36, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.13);
      }

      // 2) 일렉트로닉 하이햇
      if (step % 2 === 1 || urgency >= 1) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.getNoiseBuffer(ctx);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(7200, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(step % 4 === 2 ? 0.12 : 0.065, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        noise.connect(hp);
        hp.connect(gain);
        gain.connect(this.masterGain);
        noise.start(now);
        noise.stop(now + 0.045);
      }

      // 3) 16분음표 롤링 베이스 신스
      const bassFreq = bassPattern[step];
      if (bassFreq > 0) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(bassFreq * pitchMult, now);

        const cutoff = 750 + urgency * 420 + (this.bgmStep % 32) * 18;
        filter.type = 'lowpass';
        filter.Q.setValueAtTime(4.5, now);
        filter.frequency.setValueAtTime(cutoff, now);
        filter.frequency.exponentialRampToValueAtTime(240, now + 0.095);

        gain.gain.setValueAtTime(0.17, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.105);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.11);
      }

      // 4) 긴장감 고조 리드 아르페지오
      const leadFreq = leadPattern[step];
      if (leadFreq > 0) {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(leadFreq * pitchMult, now);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1900 + urgency * 500, now);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
        osc.connect(lp);
        lp.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.1);
      }

      this.bgmStep += 1;
      const stepMs = urgency >= 2 ? 84 : urgency >= 1 ? 95 : 106;
      this.bgmTimer = window.setTimeout(tick, stepMs);
    };

    tick();
  }

  public stopTensionBgm(): void {
    this.isBgmRunning = false;
    this.currentTrack = null;
    if (this.bgmTimer !== null) {
      clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  /**
   * 라운드 종료 시 호루라기 / 종료 부저 (마스터 GainNode 연동)
   */
  public playRoundEndBuzzer(): void {
    this.stopTensionBgm();
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const lp = ctx.createBiquadFilter();

    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.linearRampToValueAtTime(440, now + 0.45);
    osc2.frequency.setValueAtTime(660, now);
    osc2.frequency.linearRampToValueAtTime(330, now + 0.45);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1900, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);

    osc.connect(lp);
    osc2.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.58);
    osc2.stop(now + 0.58);
  }

  /**
   * 모바일 전용 선명하고 경쾌한 최대 볼륨급 기계식 카메라 셔터음 ('찰-칵!')
   * 화이트 노이즈 버스트 + 고주파 클릭음을 조합해 지연 0ms로 즉시 재생
   */
  public playShutterSound(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor) return;

    const now = ctx.currentTime;
    const noiseBuf = this.getNoiseBuffer(ctx);

    // 1단 ('찰', 0ms) + 2단 ('칵!', 46ms)
    const stages = [
      { offset: 0, noiseFreq: 3100, q: 1.0, clickStart: 3600, clickEnd: 1100, gainPeak: 0.98, dur: 0.036 },
      { offset: 0.046, noiseFreq: 1950, q: 1.3, clickStart: 2200, clickEnd: 520, gainPeak: 0.88, dur: 0.048 },
    ];

    stages.forEach((s) => {
      const t = now + s.offset;

      // A) 화이트 노이즈 버스트 (셔터 막 열림/닫힘 질감)
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(s.noiseFreq, t);
      bp.Q.setValueAtTime(s.q, t);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, t);
      nGain.gain.linearRampToValueAtTime(s.gainPeak, t + 0.002);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + s.dur);

      noiseSrc.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.compressor!);
      noiseSrc.start(t);
      noiseSrc.stop(t + s.dur + 0.01);

      // B) 고주파 기계식 금속 클릭 펄스 (선명도/타격감 강화)
      const osc = ctx.createOscillator();
      const oGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(s.clickStart, t);
      osc.frequency.exponentialRampToValueAtTime(s.clickEnd, t + 0.018);

      oGain.gain.setValueAtTime(0.001, t);
      oGain.gain.linearRampToValueAtTime(s.gainPeak * 0.72, t + 0.0015);
      oGain.gain.exponentialRampToValueAtTime(0.001, t + 0.022);

      osc.connect(oGain);
      oGain.connect(this.compressor!);
      osc.start(t);
      osc.stop(t + 0.026);
    });
  }

  /**
   * 마스터 화면 촬영 카운트 상승 시 짧은 피드백 클릭
   */
  public playMasterSnapTick(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1250, now);
    osc.frequency.exponentialRampToValueAtTime(750, now + 0.05);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }
}

export const audioEngine = new AudioEngine();
