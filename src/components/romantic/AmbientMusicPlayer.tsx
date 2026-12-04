import { useEffect, useRef, useState } from 'react';
import { Music2, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import './AmbientMusicPlayer.css';

// Warm nocturnal chord progression (Fmaj7 -> Dm9 -> Bbmaj7 -> C6)
const PROGRESSION_HZ: number[][] = [
  [174.61, 220.0, 261.63, 329.63],
  [146.83, 220.0, 261.63, 329.63],
  [116.54, 174.61, 220.0, 293.66],
  [130.81, 196.0, 220.0, 329.63],
];

export function AmbientMusicPlayer() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(0.32);

  const ctxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const timerRef = useRef<number | null>(null);
  const chordIndexRef = useRef(0);

  useEffect(() => {
    if (masterGainRef.current && ctxRef.current) {
      masterGainRef.current.gain.setTargetAtTime(
        isPlaying ? volume * 0.22 : 0,
        ctxRef.current.currentTime,
        0.18
      );
    }
  }, [volume, isPlaying]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (ctxRef.current && ctxRef.current.state !== 'closed') {
        void ctxRef.current.close();
      }
    };
  }, []);

  const triggerChord = (ctx: AudioContext, destination: AudioNode) => {
    const chord = PROGRESSION_HZ[chordIndexRef.current % PROGRESSION_HZ.length];
    chordIndexRef.current += 1;

    const now = ctx.currentTime;
    const duration = 5.4;

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((idx - 1.5) * 4, now);

      noteGain.gain.setValueAtTime(0.0001, now);
      noteGain.gain.linearRampToValueAtTime(0.14 / chord.length, now + 1.4);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(noteGain);
      noteGain.connect(destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + duration + 0.1);
    });
  };

  const handleTogglePlay = async () => {
    if (isPlaying) {
      setIsPlaying(false);
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    if (!ctxRef.current || ctxRef.current.state === 'closed') {
      const ctx = new AudioCtx();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 920;

      const master = ctx.createGain();
      master.gain.value = volume * 0.22;

      filter.connect(master);
      master.connect(ctx.destination);

      ctxRef.current = ctx;
      masterGainRef.current = master;

      // Store filter on ctxRef via closure inside interval
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      triggerChord(ctx, filter);
      timerRef.current = window.setInterval(() => {
        if (ctxRef.current && ctxRef.current.state === 'running') {
          triggerChord(ctxRef.current, filter);
        }
      }, 4800);
    } else {
      const ctx = ctxRef.current;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 920;
      if (masterGainRef.current) {
        filter.connect(masterGainRef.current);
        triggerChord(ctx, filter);
        if (timerRef.current) window.clearInterval(timerRef.current);
        timerRef.current = window.setInterval(() => {
          if (ctxRef.current && ctxRef.current.state === 'running') {
            triggerChord(ctxRef.current, filter);
          }
        }, 4800);
      }
    }

    setIsPlaying(true);
  };

  return (
    <div className="ambient-music" role="group" aria-label="Ambient background music">
      <button
        type="button"
        className={`ambient-music__toggle ${isPlaying ? 'is-playing' : ''}`}
        onClick={handleTogglePlay}
        aria-label={isPlaying ? 'Pause ambient music' : 'Play ambient music'}
        aria-pressed={isPlaying}
        title={isPlaying ? 'Pause ambient synth' : 'Play gentle ambient instrumental'}
      >
        {isPlaying ? <Pause size={13} /> : <Play size={13} />}
        <Music2 size={13} className="ambient-music__note" aria-hidden="true" />
        <span className="ambient-music__label">{isPlaying ? 'Playing' : 'Music'}</span>
      </button>

      {isPlaying && (
        <div className="ambient-music__vol">
          <button
            type="button"
            className="ambient-music__mute"
            onClick={() => setVolume((v) => (v > 0 ? 0 : 0.32))}
            aria-label={volume === 0 ? 'Unmute music' : 'Mute music'}
          >
            {volume === 0 ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(parseFloat(e.target.value))}
            aria-label="Ambient music volume"
            className="ambient-music__slider"
          />
        </div>
      )}
    </div>
  );
}
