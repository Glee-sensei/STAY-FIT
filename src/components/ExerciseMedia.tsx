import { useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { DemoAnimation, MuscleZone } from '../../shared/programmes';

export function ExerciseDemo({
  animation,
  name,
}: {
  animation: DemoAnimation;
  name: string;
}) {
  const [playing, setPlaying] = useState(true);
  const [slow, setSlow] = useState(false);

  return (
    <div
      className={`demo-player demo-${animation} ${playing ? 'is-playing' : 'is-paused'} ${slow ? 'is-slow' : ''}`}
    >
      <div className="demo-screen">
        <span className="demo-screen-label">STAY FIT · IN-APP DEMO</span>
        <svg
          viewBox="0 0 240 150"
          role="img"
          aria-label={name + ' animated bodyweight demonstration'}
        >
          <path
            d="M18 126 H222"
            stroke="#b9c9b2"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {animation === 'squat' && (
            <g
              className="demo-squat-figure"
              fill="none"
              stroke="#315d43"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="120" cy="22" r="10" fill="#d4e5c6" strokeWidth="2" />
              <path d="M120 34 L120 79 M120 46 L91 64 L83 54 M120 46 L149 64 L157 54 M120 79 L99 118 L88 118 M120 79 L141 118 L152 118" />
              <path d="M108 51 Q120 58 132 51" stroke="#8fb75e" strokeWidth="4" />
            </g>
          )}
          {animation === 'pushup' && (
            <g
              className="demo-pushup-figure"
              fill="none"
              stroke="#315d43"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="194" cy="66" r="10" fill="#d4e5c6" strokeWidth="2" />
              <path d="M181 72 L79 82 L43 90 M91 81 L79 119 M115 79 L110 119 M79 82 L53 119" />
              <path d="M82 83 L120 76" stroke="#8fb75e" strokeWidth="4" />
            </g>
          )}
          {animation === 'bridge' && (
            <g
              className="demo-bridge-figure"
              fill="none"
              stroke="#315d43"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="35" cy="105" r="10" fill="#d4e5c6" strokeWidth="2" />
              <path d="M47 106 Q76 106 103 77 Q126 60 153 86 L177 106 M153 86 L168 124 M177 106 L196 124" />
              <path d="M91 87 Q119 66 148 85" stroke="#8fb75e" strokeWidth="5" />
            </g>
          )}
          {animation === 'deadbug' && (
            <g
              className="demo-deadbug-figure"
              fill="none"
              stroke="#315d43"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="34" cy="105" r="10" fill="#d4e5c6" strokeWidth="2" />
              <path d="M46 105 L105 105 M70 103 L70 48 M70 48 L53 32 M70 48 L87 32 M105 105 L128 58 L151 43 M105 105 L126 121 L150 121" />
              <path d="M92 101 L106 101" stroke="#8fb75e" strokeWidth="5" />
            </g>
          )}
          {animation === 'lunge' && (
            <g
              className="demo-lunge-figure"
              fill="none"
              stroke="#315d43"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="118" cy="24" r="10" fill="#d4e5c6" strokeWidth="2" />
              <path d="M118 36 L118 76 M118 48 L96 64 M118 48 L140 64 M118 76 L150 92 L148 122 M118 76 L86 98 L68 122" />
              <path d="M118 76 L138 86" stroke="#8fb75e" strokeWidth="4" />
            </g>
          )}
          {animation === 'plank' && (
            <g
              className="demo-plank-figure"
              fill="none"
              stroke="#315d43"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="186" cy="84" r="10" fill="#d4e5c6" strokeWidth="2" />
              <path d="M174 88 L56 106 M162 90 L162 122 L146 122 M60 106 L44 122" />
              <path d="M96 99 L136 93" stroke="#8fb75e" strokeWidth="5" />
            </g>
          )}
          {animation === 'cardio' && (
            <g
              className="demo-cardio-figure"
              fill="none"
              stroke="#315d43"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="120" cy="24" r="10" fill="#d4e5c6" strokeWidth="2" />
              <path d="M120 36 L120 79 M120 46 L80 28 M120 46 L160 28 M120 79 L90 120 M120 79 L150 120" />
              <path d="M108 56 H132" stroke="#8fb75e" strokeWidth="4" />
            </g>
          )}
          {animation === 'hinge' && (
            <g
              className="demo-hinge-figure"
              fill="none"
              stroke="#315d43"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="164" cy="54" r="10" fill="#d4e5c6" strokeWidth="2" />
              <path d="M153 60 L96 74 L92 122 M140 64 L132 106 M96 74 L58 84" />
              <path d="M104 72 L134 65" stroke="#8fb75e" strokeWidth="5" />
            </g>
          )}
          {animation === 'dip' && (
            <g
              className="demo-dip-figure"
              fill="none"
              stroke="#315d43"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="88" cy="54" r="10" fill="#d4e5c6" strokeWidth="2" />
              <path d="M88 66 L108 92 L152 92 L166 122 M96 74 L74 96 L74 122" />
              <path d="M74 96 L84 82" stroke="#8fb75e" strokeWidth="4" />
            </g>
          )}
          {animation === 'stretch' && (
            <g
              className="demo-stretch-figure"
              fill="none"
              stroke="#315d43"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="120" cy="28" r="10" fill="#d4e5c6" strokeWidth="2" />
              <path d="M120 40 L120 84 M120 50 Q94 34 86 22 M120 50 Q146 34 154 22 M120 84 L98 122 M120 84 L142 122" />
              <path d="M104 42 Q120 26 136 42" stroke="#8fb75e" strokeWidth="4" />
            </g>
          )}
          {animation === 'mobility' && (
            <g
              className="demo-mobility-figure"
              fill="none"
              stroke="#315d43"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="120" cy="22" r="10" fill="#d4e5c6" strokeWidth="2" />
              <path d="M120 34 L120 82 M120 47 L85 61 L75 48 M120 47 L155 61 L165 48 M120 82 L101 119 L91 119 M120 82 L139 119 L149 119" />
              <path d="M110 48 Q120 54 130 48" stroke="#8fb75e" strokeWidth="4" />
            </g>
          )}
        </svg>
        <span className="demo-motion-tag">
          {playing ? (slow ? 'SLOW MOTION · 0.5×' : 'LOOPING GUIDE') : 'PAUSED'}
        </span>
      </div>
      <div className="demo-controls">
        <button
          type="button"
          className="demo-toggle"
          onClick={() => setPlaying(value => !value)}
        >
          {playing ? <Pause size={14} /> : <Play size={14} />}
          {playing ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          className={slow ? 'demo-speed active' : 'demo-speed'}
          onClick={() => setSlow(s => !s)}
        >
          {slow ? '0.5× slow' : '1× pace'}
        </button>
      </div>
      <p className="demo-caption">
        No equipment required. Built-in visual guide for pain-free range of motion.
      </p>
    </div>
  );
}

export function MuscleSketch({ zone }: { zone: MuscleZone }) {
  const highlights: Record<
    MuscleZone,
    { x: number; y: number; rx: number; ry: number; label: string }
  > = {
    full: { x: 48, y: 46, rx: 14, ry: 18, label: 'Full body' },
    legs: { x: 48, y: 78, rx: 13, ry: 12, label: 'Legs & glutes' },
    chest: { x: 48, y: 38, rx: 14, ry: 9, label: 'Chest & arms' },
    glutes: { x: 48, y: 69, rx: 13, ry: 9, label: 'Glutes & hips' },
    core: { x: 48, y: 52, rx: 11, ry: 11, label: 'Deep core' },
    back: { x: 48, y: 44, rx: 11, ry: 16, label: 'Back & spine' },
    shoulders: { x: 48, y: 31, rx: 17, ry: 8, label: 'Shoulders & arms' },
  };
  const point = highlights[zone] || highlights.full;
  return (
    <svg
      className="muscle-sketch"
      viewBox="0 0 96 112"
      role="img"
      aria-label={point.label + ' target muscle map'}
    >
      <circle
        cx="48"
        cy="13"
        r="8"
        fill="#e8eee4"
        stroke="#55715e"
        strokeWidth="1.5"
      />
      <path
        d="M38 25 Q48 20 58 25 L63 48 L58 65 L57 91 L52 91 L48 66 L43 91 L38 91 L38 65 L33 48 Z"
        fill="#e8eee4"
        stroke="#55715e"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M36 28 L25 53 L29 56 L41 39 M60 28 L71 53 L67 56 L55 39"
        fill="none"
        stroke="#55715e"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M43 91 L40 106 M53 91 L56 106"
        fill="none"
        stroke="#55715e"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <ellipse
        cx={point.x}
        cy={point.y}
        rx={point.rx}
        ry={point.ry}
        fill="#b9df70"
        fillOpacity=".9"
        stroke="#47744d"
        strokeWidth="1.2"
      />
      <path
        d="M48 22 L48 87"
        stroke="#55715e"
        strokeOpacity=".35"
        strokeDasharray="2 3"
      />
      <text x="48" y="110" textAnchor="middle" fontSize="5" fill="#42634b">
        {point.label}
      </text>
    </svg>
  );
}
