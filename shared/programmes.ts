import type { SubscriptionTier } from './plans.ts';

export type FitnessLevel = 'Beginner' | 'Intermediate' | 'Advanced';
export type WorkoutPhase = 'warmup' | 'main' | 'cooldown';
export type DemoAnimation =
  | 'mobility'
  | 'squat'
  | 'pushup'
  | 'bridge'
  | 'deadbug'
  | 'lunge'
  | 'plank'
  | 'cardio'
  | 'stretch'
  | 'hinge'
  | 'dip';

export type MuscleZone =
  | 'full'
  | 'legs'
  | 'chest'
  | 'glutes'
  | 'core'
  | 'back'
  | 'shoulders';

export interface ExercisePrescription {
  sets: number;
  reps: number;
  pace: number;
  restSeconds: number;
  label: string;
}

export interface ExerciseItem {
  id: string;
  name: string;
  purpose: string;
  phase: WorkoutPhase;
  animation: DemoAnimation;
  muscleZone: MuscleZone;
  muscles: string;
  steps: string[];
  prescriptionByLevel: Record<FitnessLevel, ExercisePrescription>;
  modifications: {
    beginner: string;
    advanced: string;
  };
  commonMistakes: string[];
  safetyNote: string;
  optionalHouseholdNote?: string;
}

export interface ProgressionWeek {
  week: number;
  title: string;
  guidance: string;
}

export interface WorkoutProgramme {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  description: string;
  requiredTier: SubscriptionTier;
  durationMinutes: number;
  frequencyLabel: string;
  equipment: 'None — bodyweight & floor space only';
  progression: ProgressionWeek[];
  exercises: ExerciseItem[];
}

export interface ProgrammeSummary {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  description: string;
  requiredTier: SubscriptionTier;
  durationMinutes: number;
  frequencyLabel: string;
  equipment: string;
  exerciseCount: number;
  phases: string[];
  locked?: boolean;
}

export const WORKOUT_PROGRAMMES: WorkoutProgramme[] = [
  {
    id: 'full-body',
    category: 'General full-body fitness',
    title: 'Everyday Full-Body Foundation',
    subtitle: 'Balanced home strength, mobility, and control',
    description:
      'A reliable all-round routine training legs, upper body, glutes, and core using only floor space and bodyweight.',
    requiredTier: 'free',
    durationMinutes: 30,
    frequencyLabel: '3–4 days / week',
    equipment: 'None — bodyweight & floor space only',
    progression: [
      { week: 1, title: 'Learn the pattern', guidance: 'Focus on smooth tempo, steady breathing, and comfortable range.' },
      { week: 2, title: 'Add control', guidance: 'Pause 1 second at the bottom of squats and top of bridges.' },
      { week: 3, title: 'Build volume', guidance: 'Add 2 reps per set where form stays crisp and pain-free.' },
      { week: 4, title: 'Step up intensity', guidance: 'Try the intermediate level or reduce rest by 10 seconds.' },
    ],
    exercises: [
      {
        id: 'warmup',
        name: 'Warm-up & mobility',
        purpose: 'Prepare joints, raise heart rate gently, and loosen shoulders and hips.',
        phase: 'warmup',
        animation: 'mobility',
        muscleZone: 'full',
        muscles: 'Whole body preparation',
        steps: [
          'March gently in place with relaxed arm swings for 60 seconds.',
          'Roll both shoulders forward and backward in smooth wide circles.',
          'Draw slow circles with your hips in both directions.',
          'Finish with 8 easy torso rotations keeping feet grounded.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 1, reps: 1, pace: 180, restSeconds: 20, label: '3 min' },
          Intermediate: { sets: 1, reps: 1, pace: 240, restSeconds: 20, label: '4 min' },
          Advanced: { sets: 1, reps: 1, pace: 240, restSeconds: 15, label: '4 min brisk' },
        },
        modifications: {
          beginner: 'Move slowly and keep circles small; hold a wall for balance if needed.',
          advanced: 'Add gentle inchworms and bodyweight hip hinges in the final minute.',
        },
        commonMistakes: ['Skipping straight into hard reps', 'Rushing fast jerking movements'],
        safetyNote: 'Stop immediately if any joint feels sharp pain or dizziness occurs.',
      },
      {
        id: 'squat',
        name: 'Bodyweight squat',
        purpose: 'Build lower-body strength for everyday sitting, standing, and climbing.',
        phase: 'main',
        animation: 'squat',
        muscleZone: 'legs',
        muscles: 'Quadriceps, glutes, and core',
        steps: [
          'Stand with feet shoulder-width apart and toes slightly turned out.',
          'Brace your core lightly and push your hips back as you bend your knees.',
          'Lower to a comfortable depth while keeping heels flat on the floor.',
          'Drive smoothly through your whole foot to stand tall again.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 2, reps: 8, pace: 5, restSeconds: 60, label: '2 × 8' },
          Intermediate: { sets: 3, reps: 12, pace: 5, restSeconds: 45, label: '3 × 12' },
          Advanced: { sets: 4, reps: 15, pace: 5, restSeconds: 40, label: '4 × 15' },
        },
        modifications: {
          beginner: 'Lower to a half squat or tap back gently onto a sturdy chair.',
          advanced: 'Use a 3-second slow lowering phase or pause 2 seconds at the bottom.',
        },
        commonMistakes: ['Heels lifting off the floor', 'Knees collapsing inward', 'Rounding the lower back'],
        safetyNote: 'Only descend as deep as stays comfortable for your knees and hips.',
        optionalHouseholdNote: 'Optional: a sturdy chair behind you can help beginners gauge squat depth.',
      },
      {
        id: 'pushup',
        name: 'Incline push-up',
        purpose: 'Strengthen chest, front shoulders, and triceps with joint-friendly leverage.',
        phase: 'main',
        animation: 'pushup',
        muscleZone: 'chest',
        muscles: 'Chest, front shoulders, and triceps',
        steps: [
          'Place hands slightly wider than shoulders on a wall, sturdy counter, or floor.',
          'Step feet back until your body forms a straight line from head to heels.',
          'Lower your chest slowly with elbows angled gently back (~45°).',
          'Press smoothly back to the start without locking elbows hard.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 2, reps: 6, pace: 5, restSeconds: 60, label: '2 × 6' },
          Intermediate: { sets: 3, reps: 10, pace: 5, restSeconds: 45, label: '3 × 10' },
          Advanced: { sets: 4, reps: 12, pace: 4, restSeconds: 40, label: '4 × 12 floor' },
        },
        modifications: {
          beginner: 'Use a higher surface like a wall to reduce pressing load.',
          advanced: 'Perform full floor push-ups with a controlled 3-second descent.',
        },
        commonMistakes: ['Hips sagging toward the floor', 'Flaring elbows straight out', 'Holding breath'],
        safetyNote: 'Always test that any surface you lean on is completely stable.',
        optionalHouseholdNote: 'Optional: a wall or kitchen counter makes incline height easy to adjust.',
      },
      {
        id: 'bridge',
        name: 'Glute bridge',
        purpose: 'Strengthen glutes and hamstrings while supporting healthy hip alignment.',
        phase: 'main',
        animation: 'bridge',
        muscleZone: 'glutes',
        muscles: 'Gluteal muscles and hamstrings',
        steps: [
          'Lie comfortably on your back with knees bent and feet flat, hip-width apart.',
          'Exhale and gently squeeze your glutes to lift hips off the floor.',
          'Stop when knees, hips, and shoulders form a straight line.',
          'Lower back down with control one vertebra at a time.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 2, reps: 10, pace: 5, restSeconds: 50, label: '2 × 10' },
          Intermediate: { sets: 3, reps: 14, pace: 5, restSeconds: 40, label: '3 × 14' },
          Advanced: { sets: 4, reps: 12, pace: 5, restSeconds: 35, label: '4 × 12 each leg' },
        },
        modifications: {
          beginner: 'Keep both feet firmly planted and lift halfway if hamstrings cramp.',
          advanced: 'Hold a 2-second squeeze at the top or progress to single-leg glute bridges.',
        },
        commonMistakes: ['Overarching the lower back at the top', 'Pushing only through toes'],
        safetyNote: 'Keep the neck relaxed and gaze softly toward the ceiling.',
      },
      {
        id: 'deadbug',
        name: 'Dead bug',
        purpose: 'Train deep core stability without straining your neck or lower back.',
        phase: 'main',
        animation: 'deadbug',
        muscleZone: 'core',
        muscles: 'Deep abdominal stabilisers and hip flexors',
        steps: [
          'Lie on your back, arms reaching up toward the ceiling, knees bent at 90°.',
          'Exhale gently and settle your lower back comfortably against the floor.',
          'Slowly extend your right arm overhead and left leg out without arching.',
          'Return to center with control and switch to the opposite side.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 2, reps: 6, pace: 6, restSeconds: 50, label: '2 × 6 / side' },
          Intermediate: { sets: 3, reps: 8, pace: 6, restSeconds: 40, label: '3 × 8 / side' },
          Advanced: { sets: 3, reps: 12, pace: 6, restSeconds: 35, label: '3 × 12 / side' },
        },
        modifications: {
          beginner: 'Tap one heel gently down at a time while keeping arms stationary.',
          advanced: 'Hover the extended heel close to the floor and pause 2 seconds.',
        },
        commonMistakes: ['Rushing the limbs', 'Letting the lower back lift strongly off the floor'],
        safetyNote: 'Reduce leg reach immediately if your lower back arches or feels strained.',
      },
      {
        id: 'cooldown',
        name: 'Cool-down & easy stretches',
        purpose: 'Lower heart rate gradually and leave joints feeling open and calm.',
        phase: 'cooldown',
        animation: 'stretch',
        muscleZone: 'full',
        muscles: 'Whole body recovery',
        steps: [
          'Walk slowly around your space for 60 seconds focusing on slow exhales.',
          'Hold a gentle chest opener by clasping hands comfortably behind you.',
          'Step into a light calf stretch on each side for 30 seconds.',
          'Finish with slow shoulder rolls and 5 relaxed deep breaths.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 1, reps: 1, pace: 180, restSeconds: 0, label: '3 min' },
          Intermediate: { sets: 1, reps: 1, pace: 240, restSeconds: 0, label: '4 min' },
          Advanced: { sets: 1, reps: 1, pace: 300, restSeconds: 0, label: '5 min' },
        },
        modifications: {
          beginner: 'Perform stretches seated if balance feels tired.',
          advanced: 'Add a gentle standing hamstring hinge and hip-flexor kneel stretch.',
        },
        commonMistakes: ['Bouncing during stretches', 'Forcing range into discomfort'],
        safetyNote: 'Stretch only to mild, comfortable tension — never pain.',
      },
    ],
  },
  {
    id: 'core',
    category: 'Core strength & stability',
    title: 'Steady Core & Posture Control',
    subtitle: 'Protect your spine and build quiet midsection strength',
    description:
      'Floor-based anti-extension and anti-rotation exercises designed for beginners through advanced athletes — no crunches or equipment required.',
    requiredTier: 'free',
    durationMinutes: 20,
    frequencyLabel: '3–5 days / week',
    equipment: 'None — bodyweight & floor space only',
    progression: [
      { week: 1, title: 'Find steady bracing', guidance: 'Focus on smooth breathing while keeping the ribcage down.' },
      { week: 2, title: 'Extend hold times', guidance: 'Add 5–10 seconds to each plank and bird-dog hold.' },
      { week: 3, title: 'Slow the tempo', guidance: 'Take 3 full seconds on every reach and return.' },
      { week: 4, title: 'Link sets smoothly', guidance: 'Trim rest intervals while maintaining perfect alignment.' },
    ],
    exercises: [
      {
        id: 'core-warm',
        name: 'Cat-cow & torso wake-up',
        purpose: 'Gently mobilize the spine before loading core stabilizers.',
        phase: 'warmup',
        animation: 'mobility',
        muscleZone: 'back',
        muscles: 'Spine, shoulders, and abdominals',
        steps: [
          'Start on hands and knees with wrists under shoulders and knees under hips.',
          'Inhale gently, lift your chest, and let your belly soften slightly.',
          'Exhale, tuck your tailbone, and softly round your upper back.',
          'Flow smoothly between positions with steady breathing.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 1, reps: 1, pace: 120, restSeconds: 15, label: '2 min' },
          Intermediate: { sets: 1, reps: 1, pace: 180, restSeconds: 15, label: '3 min' },
          Advanced: { sets: 1, reps: 1, pace: 180, restSeconds: 15, label: '3 min' },
        },
        modifications: {
          beginner: 'Do seated cat-cow motions on a chair to spare knees and wrists.',
          advanced: 'Add thoracic thread-the-needle rotations on each side.',
        },
        commonMistakes: ['Holding breath', 'Forcing extreme neck extension'],
        safetyNote: 'Place a folded towel under knees if the floor feels firm.',
      },
      {
        id: 'core-deadbug',
        name: 'Controlled dead bug',
        purpose: 'Build front-core endurance and hip-spine coordination.',
        phase: 'main',
        animation: 'deadbug',
        muscleZone: 'core',
        muscles: 'Rectus and transverse abdominis',
        steps: [
          'Lie flat with knees stacked above hips and arms pointing skyward.',
          'Gently press your lower back toward the floor.',
          'Lower opposite arm and leg together slowly.',
          'Pause briefly, return smoothly, and alternate sides.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 2, reps: 6, pace: 6, restSeconds: 45, label: '2 × 6 / side' },
          Intermediate: { sets: 3, reps: 10, pace: 6, restSeconds: 40, label: '3 × 10 / side' },
          Advanced: { sets: 4, reps: 12, pace: 6, restSeconds: 30, label: '4 × 12 / side' },
        },
        modifications: {
          beginner: 'Bend the lowering leg slightly to shorten the lever.',
          advanced: 'Keep both limbs straighter and exhale fully at extension.',
        },
        commonMistakes: ['Ribs flaring upward', 'Rushing through reps'],
        safetyNote: 'Reset if your lower back begins lifting off the mat.',
      },
      {
        id: 'core-plank',
        name: 'Forearm plank hold',
        purpose: 'Train whole-body bracing across shoulders, abs, and glutes.',
        phase: 'main',
        animation: 'plank',
        muscleZone: 'core',
        muscles: 'Abdominals, obliques, shoulders, and glutes',
        steps: [
          'Set forearms on the floor with elbows directly under shoulders.',
          'Extend legs back (or keep knees resting for beginner version).',
          'Squeeze glutes and gently draw belly button toward spine.',
          'Keep your neck long and breathe steadily throughout the hold.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 2, reps: 1, pace: 20, restSeconds: 45, label: '2 × 20s' },
          Intermediate: { sets: 3, reps: 1, pace: 35, restSeconds: 40, label: '3 × 35s' },
          Advanced: { sets: 3, reps: 1, pace: 55, restSeconds: 35, label: '3 × 55s' },
        },
        modifications: {
          beginner: 'Hold from your knees or place forearms against a wall.',
          advanced: 'Perform gentle shoulder taps or slow leg lifts while keeping hips still.',
        },
        commonMistakes: ['Hips drooping low', 'Piking hips too high', 'Holding breath'],
        safetyNote: 'End the set as soon as your lower back begins to sag.',
      },
      {
        id: 'core-bridge',
        name: 'Glute bridge march',
        purpose: 'Challenge hip stability and posterior-chain core control.',
        phase: 'main',
        animation: 'bridge',
        muscleZone: 'glutes',
        muscles: 'Glutes, hamstrings, and deep core',
        steps: [
          'Lift into a steady glute bridge with hips level.',
          'Keep hips flat and lift one foot slightly off the floor.',
          'Set it down softly and lift the opposite foot.',
          'Keep breathing evenly without twisting your pelvis.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 2, reps: 8, pace: 5, restSeconds: 50, label: '2 × 8 / side' },
          Intermediate: { sets: 3, reps: 10, pace: 5, restSeconds: 40, label: '3 × 10 / side' },
          Advanced: { sets: 3, reps: 14, pace: 5, restSeconds: 30, label: '3 × 14 / side' },
        },
        modifications: {
          beginner: 'Stick to standard two-foot glute bridges with a 2-second hold.',
          advanced: 'Straighten the lifted leg fully for a tougher lever.',
        },
        commonMistakes: ['Letting one hip drop when lifting a foot'],
        safetyNote: 'Lower hips down between sets whenever glutes or lower back fatigue.',
      },
      {
        id: 'core-cool',
        name: 'Child’s pose & belly breathing',
        purpose: 'Release spinal and hip tension and calm your nervous system.',
        phase: 'cooldown',
        animation: 'stretch',
        muscleZone: 'back',
        muscles: 'Lower back, hips, and shoulders',
        steps: [
          'Sit hips back gently toward your heels and reach arms forward.',
          'Let your forehead rest softly on the floor or folded hands.',
          'Inhale slowly for 4 seconds, expanding ribs sideways.',
          'Exhale softly for 6 seconds and relax your jaw and shoulders.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 1, reps: 1, pace: 120, restSeconds: 0, label: '2 min' },
          Intermediate: { sets: 1, reps: 1, pace: 180, restSeconds: 0, label: '3 min' },
          Advanced: { sets: 1, reps: 1, pace: 180, restSeconds: 0, label: '3 min' },
        },
        modifications: {
          beginner: 'Keep knees wider or rest seated leaning gently over pillows.',
          advanced: 'Walk hands slightly left and right to stretch each side waist.',
        },
        commonMistakes: ['Shrugging shoulders tightly by ears'],
        safetyNote: 'Skip deep knee flexion if your knees feel uncomfortable; rest on your back instead.',
      },
    ],
  },
  {
    id: 'recovery',
    category: 'Recovery & active rest',
    title: 'Gentle Reset & Active Recovery',
    subtitle: 'Loosen tight areas and restore energy on rest days',
    description:
      'Low-intensity circulation, breathing, and easy range-of-motion work that leaves you refreshed for your next training day.',
    requiredTier: 'free',
    durationMinutes: 18,
    frequencyLabel: 'Any rest day',
    equipment: 'None — bodyweight & floor space only',
    progression: [
      { week: 1, title: 'Ease stiffness', guidance: 'Keep effort around 3/10 — calm and restorative.' },
      { week: 2, title: 'Deepen breathing', guidance: 'Slow exhales to help muscles relax smoothly.' },
      { week: 3, title: 'Notice asymmetries', guidance: 'Spend an extra 15 seconds on stiffer sides.' },
      { week: 4, title: 'Make it habitual', guidance: 'Use this session after tough days or long sitting.' },
    ],
    exercises: [
      {
        id: 'rec-walk',
        name: 'Easy indoor march & arm sweeps',
        purpose: 'Increase blood flow gently to sore muscles without fatigue.',
        phase: 'warmup',
        animation: 'mobility',
        muscleZone: 'full',
        muscles: 'Whole body circulation',
        steps: [
          'Walk or march slowly around your room with light relaxed steps.',
          'Sweep both arms gently upward on an inhale and down on an exhale.',
          'Keep your shoulders dropped away from your ears.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 1, reps: 1, pace: 180, restSeconds: 0, label: '3 min' },
          Intermediate: { sets: 1, reps: 1, pace: 240, restSeconds: 0, label: '4 min' },
          Advanced: { sets: 1, reps: 1, pace: 240, restSeconds: 0, label: '4 min' },
        },
        modifications: {
          beginner: 'Seated arm sweeps and ankle circles work wonderfully.',
          advanced: 'Flow slowly into gentle knee hugs every few steps.',
        },
        commonMistakes: ['Turning active recovery into a fast workout'],
        safetyNote: 'You should be able to talk effortlessly throughout.',
      },
      {
        id: 'rec-hinge',
        name: 'Easy hip hinge & hamstring sweep',
        purpose: 'Decompress the back line of your legs gently.',
        phase: 'main',
        animation: 'hinge',
        muscleZone: 'glutes',
        muscles: 'Hamstrings, glutes, and lower back',
        steps: [
          'Stand tall with one heel slightly forward and knees soft.',
          'Hinge hips back smoothly with a long, flat spine.',
          'Sweep hands softly down toward your shin, then stand back up.',
          'Alternate legs at an unhurried rhythm.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 2, reps: 6, pace: 6, restSeconds: 20, label: '2 × 6 / side' },
          Intermediate: { sets: 2, reps: 8, pace: 6, restSeconds: 20, label: '2 × 8 / side' },
          Advanced: { sets: 3, reps: 10, pace: 6, restSeconds: 15, label: '3 × 10 / side' },
        },
        modifications: {
          beginner: 'Hold a small bend in both knees and hinge less deeply.',
          advanced: 'Pause gently for 2 seconds at the bottom stretch.',
        },
        commonMistakes: ['Rounding the back aggressively to touch toes'],
        safetyNote: 'Never force a hamstring stretch; keep it mild and steady.',
      },
      {
        id: 'rec-bridge',
        name: 'Slow relaxation bridge',
        purpose: 'Open tight hip flexors gently after sitting.',
        phase: 'main',
        animation: 'bridge',
        muscleZone: 'glutes',
        muscles: 'Glutes and front hips',
        steps: [
          'Lie flat with knees bent and heels comfortable.',
          'Lift hips smoothly over 3 seconds, opening the front of your hips.',
          'Pause for 2 seconds and lower over 3 seconds.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 2, reps: 6, pace: 8, restSeconds: 30, label: '2 × 6 slow' },
          Intermediate: { sets: 2, reps: 8, pace: 8, restSeconds: 30, label: '2 × 8 slow' },
          Advanced: { sets: 3, reps: 10, pace: 8, restSeconds: 25, label: '3 × 10 slow' },
        },
        modifications: {
          beginner: 'Keep lift range low and easy.',
          advanced: 'Add an overhead arm reach as hips rise.',
        },
        commonMistakes: ['Moving fast instead of lingering calmly'],
        safetyNote: 'Stop if your lower back tightens.',
      },
      {
        id: 'rec-stretch',
        name: 'Full-body decompression breathing',
        purpose: 'Wind down muscles and encourage restful recovery.',
        phase: 'cooldown',
        animation: 'stretch',
        muscleZone: 'full',
        muscles: 'Ribcage, chest, and spine',
        steps: [
          'Lie on your back or sit comfortably upright.',
          'Inhale gently through your nose for 4 seconds.',
          'Exhale slowly through your mouth for 6 seconds.',
          'Scan from shoulders to feet and let go of extra tension.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 1, reps: 1, pace: 180, restSeconds: 0, label: '3 min' },
          Intermediate: { sets: 1, reps: 1, pace: 240, restSeconds: 0, label: '4 min' },
          Advanced: { sets: 1, reps: 1, pace: 300, restSeconds: 0, label: '5 min' },
        },
        modifications: {
          beginner: 'Rest hands lightly on your belly to feel each breath.',
          advanced: 'Include gentle supine spinal twists for 45 seconds per side.',
        },
        commonMistakes: ['Rushing back to screens immediately'],
        safetyNote: 'If slow breathing feels lightheaded, return to your natural rhythm.',
      },
    ],
  },
  {
    id: 'fat-loss',
    category: 'Weight management & fat loss',
    title: 'Metabolic Home Circuit',
    subtitle: 'Joint-smart cardio-strength intervals for sustainable burn',
    description:
      'Brisk, zero-equipment bodyweight circuits built to raise energy expenditure, protect lean muscle, and stay adaptable for all levels.',
    requiredTier: 'starter',
    durationMinutes: 28,
    frequencyLabel: '3–4 days / week',
    equipment: 'None — bodyweight & floor space only',
    progression: [
      { week: 1, title: 'Establish steady rhythm', guidance: 'Keep movements smooth and control your breathing.' },
      { week: 2, title: 'Trim transitions', guidance: 'Move purposefully between exercises while respecting rest.' },
      { week: 3, title: 'Add work duration', guidance: 'Increase main reps or add 5 seconds per cardio interval.' },
      { week: 4, title: 'Step up intensity', guidance: 'Try the next level or an extra steady-state round.' },
    ],
    exercises: [
      {
        id: 'fl-warm',
        name: 'Dynamic step & arm warm-up',
        purpose: 'Raise body temperature and prepare joints for brisk intervals.',
        phase: 'warmup',
        animation: 'mobility',
        muscleZone: 'full',
        muscles: 'Whole body preparation',
        steps: [
          'March in place briskly for 60 seconds.',
          'Step side-to-side with gentle arm pulls across the chest.',
          'Add 10 easy bodyweight half-squats to finish.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 1, reps: 1, pace: 180, restSeconds: 20, label: '3 min' },
          Intermediate: { sets: 1, reps: 1, pace: 240, restSeconds: 20, label: '4 min' },
          Advanced: { sets: 1, reps: 1, pace: 240, restSeconds: 15, label: '4 min' },
        },
        modifications: {
          beginner: 'Keep pace gentle and low impact.',
          advanced: 'Add brisk knee drives in the last minute.',
        },
        commonMistakes: ['Jumping straight into high-tempo intervals'],
        safetyNote: 'Hydrate to thirst before starting, especially on warm days.',
      },
      {
        id: 'fl-squat',
        name: 'Tempo squat to reach',
        purpose: 'Engage large muscle groups continuously for efficient energy use.',
        phase: 'main',
        animation: 'squat',
        muscleZone: 'legs',
        muscles: 'Quads, glutes, shoulders, and core',
        steps: [
          'Squat smoothly with feet grounded shoulder-width apart.',
          'Drive up tall and reach both arms overhead without arching.',
          'Settle straight into the next controlled rep.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 3, reps: 10, pace: 4, restSeconds: 50, label: '3 × 10' },
          Intermediate: { sets: 3, reps: 14, pace: 4, restSeconds: 40, label: '3 × 14' },
          Advanced: { sets: 4, reps: 16, pace: 3, restSeconds: 35, label: '4 × 16' },
        },
        modifications: {
          beginner: 'Squat halfway and keep reaches shoulder-height.',
          advanced: 'Add a quick controlled calf raise at the top of every rep.',
        },
        commonMistakes: ['Rounding forward during descent', 'Holding breath'],
        safetyNote: 'Choose a cooler room and extra rest when humidity is high.',
      },
      {
        id: 'fl-cardio',
        name: 'Low-impact power jacks',
        purpose: 'Elevate heart rate safely without harsh landing impact.',
        phase: 'main',
        animation: 'cardio',
        muscleZone: 'full',
        muscles: 'Heart, legs, shoulders, and core',
        steps: [
          'Step one foot out wide while raising both arms overhead.',
          'Bring foot and arms cleanly back to center.',
          'Alternate sides briskly while keeping knees soft.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 3, reps: 1, pace: 30, restSeconds: 45, label: '3 × 30s' },
          Intermediate: { sets: 3, reps: 1, pace: 45, restSeconds: 30, label: '3 × 45s' },
          Advanced: { sets: 4, reps: 1, pace: 50, restSeconds: 25, label: '4 × 50s' },
        },
        modifications: {
          beginner: 'Step slowly and raise arms halfway.',
          advanced: 'Progress to soft-landing full jumping jacks.',
        },
        commonMistakes: ['Landing stiff-legged', 'Letting pace drop to erratic jerks'],
        safetyNote: 'Stop immediately if dizzy, lightheaded, or short of breath beyond normal effort.',
      },
      {
        id: 'fl-push',
        name: 'Incline push-up',
        purpose: 'Keep upper-body lean muscle strong during weight management.',
        phase: 'main',
        animation: 'pushup',
        muscleZone: 'chest',
        muscles: 'Chest, shoulders, triceps, and core',
        steps: [
          'Brace in a straight body line with hands on wall, counter, or floor.',
          'Lower chest smoothly with elbows slightly tucked.',
          'Drive back up cleanly and exhale.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 2, reps: 8, pace: 5, restSeconds: 50, label: '2 × 8' },
          Intermediate: { sets: 3, reps: 12, pace: 4, restSeconds: 40, label: '3 × 12' },
          Advanced: { sets: 4, reps: 14, pace: 4, restSeconds: 35, label: '4 × 14' },
        },
        modifications: {
          beginner: 'Higher incline makes reps smooth and safe.',
          advanced: 'Lower to floor push-ups or slow tempo.',
        },
        commonMistakes: ['Sagging lower back', 'Cutting reps short'],
        safetyNote: 'Use only rock-solid stable surfaces.',
      },
      {
        id: 'fl-cool',
        name: 'Cooldown walk & stretch',
        purpose: 'Bring heart rate down safely and start recovery.',
        phase: 'cooldown',
        animation: 'stretch',
        muscleZone: 'full',
        muscles: 'Calves, quads, and chest',
        steps: [
          'Walk softly for 90 seconds breathing deeply.',
          'Stretch calves, thighs, and open your chest calmly.',
          'Finish with slow exhales.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 1, reps: 1, pace: 180, restSeconds: 0, label: '3 min' },
          Intermediate: { sets: 1, reps: 1, pace: 240, restSeconds: 0, label: '4 min' },
          Advanced: { sets: 1, reps: 1, pace: 240, restSeconds: 0, label: '4 min' },
        },
        modifications: {
          beginner: 'Hold onto a wall during leg stretches.',
          advanced: 'Hold each stretch steadily for 40 seconds.',
        },
        commonMistakes: ['Sitting down immediately after intense intervals'],
        safetyNote: 'Keep cooling down until breathing feels calm.',
      },
    ],
  },
  {
    id: 'strength',
    category: 'Bodyweight strength building',
    title: 'Progressive Calisthenics Strength',
    subtitle: 'Build real relative strength with smart leverage',
    description:
      'Structured compound bodyweight lifts using tempo, pauses, and single-limb variations to get stronger without a single weight.',
    requiredTier: 'starter',
    durationMinutes: 35,
    frequencyLabel: '3–4 days / week',
    equipment: 'None — bodyweight & floor space only',
    progression: [
      { week: 1, title: 'Control the eccentric', guidance: 'Take 3 seconds lowering every main strength rep.' },
      { week: 2, title: 'Add crisp pauses', guidance: 'Hold 1–2 seconds at the hardest point of each rep.' },
      { week: 3, title: 'Build strength volume', guidance: 'Add 1–2 reps per set across your main compound lifts.' },
      { week: 4, title: 'Advance leverage', guidance: 'Shift to a deeper incline, split stance, or next level.' },
    ],
    exercises: [
      {
        id: 'st-warm',
        name: 'Joint prep & activation',
        purpose: 'Prime wrists, shoulders, hips, and ankles for heavier bodyweight tension.',
        phase: 'warmup',
        animation: 'mobility',
        muscleZone: 'full',
        muscles: 'Joints and stabilizers',
        steps: [
          'Perform slow wrist circles and shoulder rolls.',
          'Complete 8 controlled bodyweight hinges and 6 half-squats.',
          'Wake up core with a brief 15-second gentle brace.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 1, reps: 1, pace: 180, restSeconds: 20, label: '3 min' },
          Intermediate: { sets: 1, reps: 1, pace: 240, restSeconds: 20, label: '4 min' },
          Advanced: { sets: 1, reps: 1, pace: 240, restSeconds: 20, label: '4 min' },
        },
        modifications: {
          beginner: 'Keep range smaller and take your time.',
          advanced: 'Add 5 slow scapular push-ups.',
        },
        commonMistakes: ['Skipping wrist and shoulder prep before pressing'],
        safetyNote: 'Stop any movement that pinches a joint.',
      },
      {
        id: 'st-lunge',
        name: 'Reverse lunge',
        purpose: 'Develop single-leg strength, balance, and glute power.',
        phase: 'main',
        animation: 'lunge',
        muscleZone: 'legs',
        muscles: 'Quads, glutes, hamstrings, and balance stabilizers',
        steps: [
          'Stand tall and step one foot softly backward.',
          'Lower both knees smoothly until comfortable.',
          'Press through your front heel to return standing tall.',
          'Alternate sides smoothly with upright posture.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 2, reps: 6, pace: 5, restSeconds: 60, label: '2 × 6 / leg' },
          Intermediate: { sets: 3, reps: 10, pace: 5, restSeconds: 50, label: '3 × 10 / leg' },
          Advanced: { sets: 4, reps: 12, pace: 5, restSeconds: 45, label: '4 × 12 / leg' },
        },
        modifications: {
          beginner: 'Take a shorter step back and lightly steady yourself against a wall.',
          advanced: 'Hover the back knee just off the floor for 2 seconds each rep.',
        },
        commonMistakes: ['Front knee wobbling inward', 'Crashing the back knee onto the floor'],
        safetyNote: 'Step straight back on train tracks (hip width), not a tightrope.',
      },
      {
        id: 'st-push',
        name: 'Tempo push-up',
        purpose: 'Maximize upper-body pushing strength with slow controlled tension.',
        phase: 'main',
        animation: 'pushup',
        muscleZone: 'chest',
        muscles: 'Chest, shoulders, triceps, and core',
        steps: [
          'Hold a solid plank line on wall, sturdy counter, or floor.',
          'Lower smoothly for 3 full seconds.',
          'Pause for 1 second near the bottom without collapsing.',
          'Push forcefully back to the top.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 3, reps: 6, pace: 6, restSeconds: 60, label: '3 × 6' },
          Intermediate: { sets: 3, reps: 10, pace: 6, restSeconds: 55, label: '3 × 10' },
          Advanced: { sets: 4, reps: 12, pace: 6, restSeconds: 50, label: '4 × 12' },
        },
        modifications: {
          beginner: 'Elevate hands on a wall or counter.',
          advanced: 'Narrow hand spacing slightly or elevate feet safely.',
        },
        commonMistakes: ['Racing the lowering phase', 'Head jutting forward'],
        safetyNote: 'Keep shoulders away from ears and end set if form breaks.',
      },
      {
        id: 'st-hinge',
        name: 'Single-leg Romanian hinge',
        purpose: 'Strengthen hamstrings, glutes, and lower-back stability.',
        phase: 'main',
        animation: 'hinge',
        muscleZone: 'glutes',
        muscles: 'Hamstrings, glutes, and core',
        steps: [
          'Soften your standing knee and brace your midsection.',
          'Hinge hips back while sliding the opposite leg straight behind you.',
          'Stop when you feel a strong hamstring stretch with a flat back.',
          'Drive hips forward to stand cleanly.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 2, reps: 6, pace: 6, restSeconds: 50, label: '2 × 6 / leg' },
          Intermediate: { sets: 3, reps: 8, pace: 6, restSeconds: 45, label: '3 × 8 / leg' },
          Advanced: { sets: 3, reps: 12, pace: 6, restSeconds: 40, label: '3 × 12 / leg' },
        },
        modifications: {
          beginner: 'Keep the back toes lightly touching the floor (kickstand hinge).',
          advanced: 'Hold 2 seconds at horizontal with arms reaching forward.',
        },
        commonMistakes: ['Twisting the pelvis open', 'Rounding the upper back'],
        safetyNote: 'Light fingertip wall support is totally fine for beginners.',
      },
      {
        id: 'st-cool',
        name: 'Unwind & shoulder/hip stretch',
        purpose: 'Release tension from heavy strength sets.',
        phase: 'cooldown',
        animation: 'stretch',
        muscleZone: 'full',
        muscles: 'Hips, chest, and shoulders',
        steps: [
          'Hold a gentle chest opener for 30 seconds.',
          'Stretch each quad comfortably while holding a wall.',
          'Finish with slow nasal breathing.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 1, reps: 1, pace: 180, restSeconds: 0, label: '3 min' },
          Intermediate: { sets: 1, reps: 1, pace: 240, restSeconds: 0, label: '4 min' },
          Advanced: { sets: 1, reps: 1, pace: 240, restSeconds: 0, label: '4 min' },
        },
        modifications: {
          beginner: 'Perform gentle stretches seated if preferred.',
          advanced: 'Add a calf and wrist flexor stretch.',
        },
        commonMistakes: ['Skipping cool-down completely'],
        safetyNote: 'Stop stretching if sharp pulling appears.',
      },
    ],
  },
  {
    id: 'muscle',
    category: 'Muscle development',
    title: 'Hypertrophy Bodyweight Builder',
    subtitle: 'High time-under-tension routines for lean muscle growth',
    description:
      'Focused higher-volume bodyweight sets, controlled eccentrics, and near-failure safe pacing to stimulate muscle growth at home.',
    requiredTier: 'plus',
    durationMinutes: 40,
    frequencyLabel: '4 days / week',
    equipment: 'None — bodyweight & floor space only',
    progression: [
      { week: 1, title: 'Dial in muscle mind-connection', guidance: 'Slow every lowering phase to feel target muscles work.' },
      { week: 2, title: 'Add reps cleanly', guidance: 'Push sets toward 2 clean reps shy of losing form.' },
      { week: 3, title: 'Extend tension', guidance: 'Hold brief 2-second pauses at peak contraction.' },
      { week: 4, title: 'Volume peak', guidance: 'Complete full target sets, then take a lighter recovery week.' },
    ],
    exercises: [
      {
        id: 'mu-warm',
        name: 'Upper & lower flow warm-up',
        purpose: 'Prepare target muscles and connective tissue for volume.',
        phase: 'warmup',
        animation: 'mobility',
        muscleZone: 'full',
        muscles: 'Shoulders, chest, hips, and legs',
        steps: [
          'Circle arms wide forward and back for 45 seconds.',
          'Perform 10 easy bodyweight squats and 6 wall push-ups.',
          'Finish with slow hip hinges.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 1, reps: 1, pace: 180, restSeconds: 20, label: '3 min' },
          Intermediate: { sets: 1, reps: 1, pace: 240, restSeconds: 20, label: '4 min' },
          Advanced: { sets: 1, reps: 1, pace: 240, restSeconds: 15, label: '4 min' },
        },
        modifications: {
          beginner: 'Halve the warm-up squat depth.',
          advanced: 'Add scapular push-ups and calf raises.',
        },
        commonMistakes: ['Fatiguing yourself during the warm-up'],
        safetyNote: 'Keep warm-up light and fluid.',
      },
      {
        id: 'mu-squat',
        name: 'Slow 1¼ bodyweight squat',
        purpose: 'Increase quad and glute tension without adding external load.',
        phase: 'main',
        animation: 'squat',
        muscleZone: 'legs',
        muscles: 'Quadriceps and glutes',
        steps: [
          'Lower slowly to the bottom over 3 seconds.',
          'Rise a quarter of the way up, drop right back down.',
          'Then stand smoothly all the way tall — that equals one rep.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 3, reps: 8, pace: 6, restSeconds: 60, label: '3 × 8' },
          Intermediate: { sets: 3, reps: 12, pace: 6, restSeconds: 50, label: '3 × 12' },
          Advanced: { sets: 4, reps: 14, pace: 6, restSeconds: 45, label: '4 × 14' },
        },
        modifications: {
          beginner: 'Use standard steady tempo squats.',
          advanced: 'Add a 2-second bottom hold before the quarter pulse.',
        },
        commonMistakes: ['Bouncing rapidly at the bottom'],
        safetyNote: 'Stay inside pain-free knee tracking.',
      },
      {
        id: 'mu-dip',
        name: 'Controlled bodyweight triceps dip',
        purpose: 'Target triceps and front shoulders for balanced arm development.',
        phase: 'main',
        animation: 'dip',
        muscleZone: 'shoulders',
        muscles: 'Triceps, front shoulders, and chest',
        steps: [
          'Sit on the floor with knees bent and hands placed behind hips, fingers forward.',
          'Lift hips gently off the floor keeping shoulders down and proud.',
          'Bend elbows slightly backward to lower smoothly.',
          'Press smoothly back up without shrugging shoulders.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 2, reps: 8, pace: 5, restSeconds: 60, label: '2 × 8 floor' },
          Intermediate: { sets: 3, reps: 12, pace: 5, restSeconds: 50, label: '3 × 12' },
          Advanced: { sets: 4, reps: 15, pace: 5, restSeconds: 45, label: '4 × 15' },
        },
        modifications: {
          beginner: 'Keep elbows bending only a small range while feet stay planted close.',
          advanced: 'Extend legs straighter or optionally use a very sturdy low bench/chair.',
        },
        commonMistakes: ['Shoulders rolling up toward ears', 'Dropping hips too deep'],
        safetyNote: 'Stop immediately if front shoulders feel pinched.',
        optionalHouseholdNote: 'Optional: a rock-solid low bench or chair increases range for advanced users.',
      },
      {
        id: 'mu-push',
        name: 'Pause push-up',
        purpose: 'Drive upper-body muscle growth through strict bottom control.',
        phase: 'main',
        animation: 'pushup',
        muscleZone: 'chest',
        muscles: 'Chest, shoulders, and triceps',
        steps: [
          'Set hands on wall, counter, or floor with full body tension.',
          'Lower with control and pause 2 full seconds just above surface.',
          'Press cleanly to the top squeezing chest gently.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 3, reps: 6, pace: 6, restSeconds: 60, label: '3 × 6' },
          Intermediate: { sets: 3, reps: 10, pace: 6, restSeconds: 55, label: '3 × 10' },
          Advanced: { sets: 4, reps: 14, pace: 6, restSeconds: 50, label: '4 × 14' },
        },
        modifications: {
          beginner: 'Raise hand height on a wall or counter.',
          advanced: 'Perform slow floor reps with hands slightly closer together.',
        },
        commonMistakes: ['Resting belly on floor during the pause'],
        safetyNote: 'End set cleanly when lower back begins to dip.',
      },
      {
        id: 'mu-bridge',
        name: 'High-squeeze glute bridge',
        purpose: 'Develop posterior-chain fullness and hip strength.',
        phase: 'main',
        animation: 'bridge',
        muscleZone: 'glutes',
        muscles: 'Glutes and hamstrings',
        steps: [
          'Drive heels firmly down and lift hips smoothly.',
          'Squeeze glutes intentionally for 2 full seconds at the top.',
          'Lower slowly until hips nearly kiss the floor and repeat.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 3, reps: 10, pace: 5, restSeconds: 45, label: '3 × 10' },
          Intermediate: { sets: 3, reps: 15, pace: 5, restSeconds: 40, label: '3 × 15' },
          Advanced: { sets: 4, reps: 12, pace: 5, restSeconds: 40, label: '4 × 12 / leg' },
        },
        modifications: {
          beginner: 'Pause lightly at the bottom to reset.',
          advanced: 'Switch to single-leg repetitions.',
        },
        commonMistakes: ['Hyperextending lower back instead of squeezing glutes'],
        safetyNote: 'Keep neck relaxed and chin neutral.',
      },
      {
        id: 'mu-cool',
        name: 'Full-body lengthening cool-down',
        purpose: 'Calm pumped muscles and maintain smooth joint range.',
        phase: 'cooldown',
        animation: 'stretch',
        muscleZone: 'full',
        muscles: 'Whole body recovery',
        steps: [
          'Open chest gently and breathe deeply into ribs.',
          'Hold a light triceps overhead stretch each arm.',
          'Stretch glutes and hips softly while lying on your back.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 1, reps: 1, pace: 180, restSeconds: 0, label: '3 min' },
          Intermediate: { sets: 1, reps: 1, pace: 240, restSeconds: 0, label: '4 min' },
          Advanced: { sets: 1, reps: 1, pace: 240, restSeconds: 0, label: '4 min' },
        },
        modifications: {
          beginner: 'Reduce stretch depth as needed.',
          advanced: 'Add gentle figure-4 hip stretch on each side.',
        },
        commonMistakes: ['Bouncing inside tight stretches'],
        safetyNote: 'Stay calm and pain-free.',
      },
    ],
  },
  {
    id: 'mobility',
    category: 'Flexibility & mobility',
    title: 'Fluid Mobility & Joint Freedom',
    subtitle: 'Active flexibility for hips, shoulders, spine, and ankles',
    description:
      'Control-first mobility flows that actively strengthen end ranges instead of only passive stretching.',
    requiredTier: 'plus',
    durationMinutes: 25,
    frequencyLabel: '3–5 days / week',
    equipment: 'None — bodyweight & floor space only',
    progression: [
      { week: 1, title: 'Explore current range', guidance: 'Move smoothly within pain-free angles.' },
      { week: 2, title: 'Control end range', guidance: 'Pause softly at the farthest comfortable position.' },
      { week: 3, title: 'Smooth transitions', guidance: 'Link breathing directly with movement flow.' },
      { week: 4, title: 'Maintain daily ease', guidance: 'Pair 10 minutes with strength days or mornings.' },
    ],
    exercises: [
      {
        id: 'mob-prep',
        name: 'Neck, shoulder & wrist cars',
        purpose: 'Lubricate upper joints with slow controlled circles.',
        phase: 'warmup',
        animation: 'mobility',
        muscleZone: 'shoulders',
        muscles: 'Shoulders, neck, and wrists',
        steps: [
          'Roll shoulders slowly up, back, down, and forward.',
          'Draw slow, gentle semi-circles with your chin across your chest.',
          'Rotate wrists smoothly in both directions.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 1, reps: 1, pace: 150, restSeconds: 10, label: '2.5 min' },
          Intermediate: { sets: 1, reps: 1, pace: 180, restSeconds: 10, label: '3 min' },
          Advanced: { sets: 1, reps: 1, pace: 210, restSeconds: 10, label: '3.5 min' },
        },
        modifications: {
          beginner: 'Keep circles compact and comfortable.',
          advanced: 'Add slow full arm shoulder rotations.',
        },
        commonMistakes: ['Moving too quickly and shrugging neck'],
        safetyNote: 'Avoid dropping head far backward.',
      },
      {
        id: 'mob-lunge',
        name: 'World’s easiest lunge opener',
        purpose: 'Loosen tight hip flexors and improve thoracic rotation.',
        phase: 'main',
        animation: 'lunge',
        muscleZone: 'legs',
        muscles: 'Hip flexors, groin, and upper spine',
        steps: [
          'Step forward smoothly into a long gentle lunge.',
          'Tuck tailbone softly to feel an easy front-hip stretch.',
          'Raise the opposite arm slightly and breathe into your side ribs.',
          'Switch legs slowly.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 2, reps: 5, pace: 8, restSeconds: 20, label: '2 × 5 / side' },
          Intermediate: { sets: 3, reps: 6, pace: 8, restSeconds: 20, label: '3 × 6 / side' },
          Advanced: { sets: 3, reps: 8, pace: 10, restSeconds: 15, label: '3 × 8 / side' },
        },
        modifications: {
          beginner: 'Kneel on a folded towel for comfort.',
          advanced: 'Float back knee slightly off floor and rotate chest slowly.',
        },
        commonMistakes: ['Arching lower back instead of tucking pelvis'],
        safetyNote: 'Use fingertip wall support anytime for stability.',
      },
      {
        id: 'mob-hinge',
        name: 'Active hinge & thoracic reach',
        purpose: 'Build hamstring length with active posterior strength.',
        phase: 'main',
        animation: 'hinge',
        muscleZone: 'back',
        muscles: 'Hamstrings, spine, and glutes',
        steps: [
          'Hinge hips back smoothly with soft knees.',
          'Keep spine long and gently sweep arms wide like wings.',
          'Stand smoothly tall and squeeze glutes lightly.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 2, reps: 6, pace: 6, restSeconds: 25, label: '2 × 6' },
          Intermediate: { sets: 3, reps: 8, pace: 6, restSeconds: 20, label: '3 × 8' },
          Advanced: { sets: 3, reps: 10, pace: 7, restSeconds: 20, label: '3 × 10' },
        },
        modifications: {
          beginner: 'Bend knees more freely.',
          advanced: 'Pause 3 seconds at bottom hinge with open chest.',
        },
        commonMistakes: ['Locking knees rigidly'],
        safetyNote: 'Mild hamstring tension only.',
      },
      {
        id: 'mob-cool',
        name: 'Floor unwind & slow exhales',
        purpose: 'Lock in new mobility while calming your heart rate.',
        phase: 'cooldown',
        animation: 'stretch',
        muscleZone: 'full',
        muscles: 'Spine, hips, and chest',
        steps: [
          'Lie flat and gently rock bent knees side to side.',
          'Take slow calm breaths into your lower ribs.',
          'Pause quietly for 30 seconds before standing.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 1, reps: 1, pace: 180, restSeconds: 0, label: '3 min' },
          Intermediate: { sets: 1, reps: 1, pace: 240, restSeconds: 0, label: '4 min' },
          Advanced: { sets: 1, reps: 1, pace: 240, restSeconds: 0, label: '4 min' },
        },
        modifications: {
          beginner: 'Keep knees close to upright.',
          advanced: 'Hold gentle knee-drop twists for 40 seconds per side.',
        },
        commonMistakes: ['Forcing knees to touch the floor'],
        safetyNote: 'Stand up gradually to prevent lightheadedness.',
      },
    ],
  },
  {
    id: 'cardio',
    category: 'Cardiovascular fitness & endurance',
    title: 'Home Endurance & Stamina Engine',
    subtitle: 'Heart-pumping zero-equipment conditioning intervals',
    description:
      'Scalable aerobic and anaerobic bodyweight intervals to build stamina, work capacity, and faster recovery without a treadmill or bike.',
    requiredTier: 'elite',
    durationMinutes: 30,
    frequencyLabel: '3–4 days / week',
    equipment: 'None — bodyweight & floor space only',
    progression: [
      { week: 1, title: 'Build aerobic base', guidance: 'Maintain steady rhythmic breathing throughout every block.' },
      { week: 2, title: 'Increase work intervals', guidance: 'Hold steady pace for 5–10 extra seconds per round.' },
      { week: 3, title: 'Sharpen recovery', guidance: 'Use nasal breathing during rest windows to settle faster.' },
      { week: 4, title: 'Peak endurance week', guidance: 'Complete all rounds cleanly, matching rep speed from round 1 to last.' },
    ],
    exercises: [
      {
        id: 'ca-warm',
        name: 'Progressive pulse raiser',
        purpose: 'Bring heart rate up smoothly before brisk endurance sets.',
        phase: 'warmup',
        animation: 'mobility',
        muscleZone: 'full',
        muscles: 'Heart, lungs, and whole body',
        steps: [
          'March slowly for 60 seconds, gradually swinging arms higher.',
          'Transition to gentle side steps with torso twists.',
          'Add 30 seconds of easy calf raises and shoulder rolls.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 1, reps: 1, pace: 180, restSeconds: 20, label: '3 min' },
          Intermediate: { sets: 1, reps: 1, pace: 240, restSeconds: 20, label: '4 min' },
          Advanced: { sets: 1, reps: 1, pace: 240, restSeconds: 15, label: '4 min' },
        },
        modifications: {
          beginner: 'Keep all steps low and relaxed.',
          advanced: 'Add gentle shadow boxing footwork at the end.',
        },
        commonMistakes: ['Starting hard before lungs warm up'],
        safetyNote: 'Adjust pace immediately on hot or humid days.',
      },
      {
        id: 'ca-jacks',
        name: 'Rhythmic step/jump jacks',
        purpose: 'Drive steady cardiovascular conditioning.',
        phase: 'main',
        animation: 'cardio',
        muscleZone: 'full',
        muscles: 'Cardiovascular system, calves, and shoulders',
        steps: [
          'Begin with smooth low-impact step-outs or soft jumping jacks.',
          'Raise arms cleanly overhead and bring back down on rhythm.',
          'Keep knees soft and land quietly.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 3, reps: 1, pace: 30, restSeconds: 45, label: '3 × 30s' },
          Intermediate: { sets: 4, reps: 1, pace: 45, restSeconds: 30, label: '4 × 45s' },
          Advanced: { sets: 5, reps: 1, pace: 60, restSeconds: 25, label: '5 × 60s' },
        },
        modifications: {
          beginner: 'Low-impact stepping version only.',
          advanced: 'Crisp full-range jacks keeping pace consistent across all 5 sets.',
        },
        commonMistakes: ['Stomping loudly on heels', 'Holding breath'],
        safetyNote: 'Stop and rest if you feel dizzy, chest pain, or unwell.',
      },
      {
        id: 'ca-lunge',
        name: 'Alternating cardio reverse lunge',
        purpose: 'Combine leg endurance with elevated heart rate.',
        phase: 'main',
        animation: 'lunge',
        muscleZone: 'legs',
        muscles: 'Quads, glutes, and lungs',
        steps: [
          'Step smoothly back into a controlled reverse lunge.',
          'Drive up tall and immediately switch legs.',
          'Keep torso upright and breathing rhythmic.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 3, reps: 1, pace: 30, restSeconds: 50, label: '3 × 30s' },
          Intermediate: { sets: 4, reps: 1, pace: 40, restSeconds: 35, label: '4 × 40s' },
          Advanced: { sets: 4, reps: 1, pace: 50, restSeconds: 30, label: '4 × 50s' },
        },
        modifications: {
          beginner: 'Slow tempo with shallow step-back.',
          advanced: 'Add a quick knee drive on the way up.',
        },
        commonMistakes: ['Leaning heavily forward on front thigh'],
        safetyNote: 'Maintain hip-width stance for steady balance.',
      },
      {
        id: 'ca-plank',
        name: 'Mountain-climber plank pace',
        purpose: 'Build core stamina alongside athletic cardiovascular output.',
        phase: 'main',
        animation: 'plank',
        muscleZone: 'core',
        muscles: 'Core, shoulders, hip flexors, and lungs',
        steps: [
          'Hold a firm high plank (hands on wall, counter, or floor).',
          'Draw one knee gently forward toward your chest.',
          'Set foot back cleanly and alternate sides rhythmically.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 3, reps: 1, pace: 20, restSeconds: 50, label: '3 × 20s' },
          Intermediate: { sets: 3, reps: 1, pace: 35, restSeconds: 40, label: '3 × 35s' },
          Advanced: { sets: 4, reps: 1, pace: 45, restSeconds: 30, label: '4 × 45s' },
        },
        modifications: {
          beginner: 'Hands elevated on wall/counter with slow march steps.',
          advanced: 'Floor plank with brisk, quiet foot switches and flat hips.',
        },
        commonMistakes: ['Bouncing hips wildly up and down'],
        safetyNote: 'Keep shoulders strong over wrists and stop if wrists hurt.',
      },
      {
        id: 'ca-cool',
        name: 'Gradual heart-rate cool-down',
        purpose: 'Help circulation settle smoothly after endurance work.',
        phase: 'cooldown',
        animation: 'stretch',
        muscleZone: 'full',
        muscles: 'Whole body recovery',
        steps: [
          'Walk slowly around the room for 2 minutes.',
          'Stretch calves, quads, and chest gently.',
          'Drink to thirst and finish with calm exhales.',
        ],
        prescriptionByLevel: {
          Beginner: { sets: 1, reps: 1, pace: 180, restSeconds: 0, label: '3 min' },
          Intermediate: { sets: 1, reps: 1, pace: 240, restSeconds: 0, label: '4 min' },
          Advanced: { sets: 1, reps: 1, pace: 240, restSeconds: 0, label: '4 min' },
        },
        modifications: {
          beginner: 'Keep walking easy until pulse drops noticeably.',
          advanced: 'Include slow hip-flexor stretches.',
        },
        commonMistakes: ['Stopping completely and sitting right after the last interval'],
        safetyNote: 'Never rush recovery in warm environments.',
      },
    ],
  },
];

export function summarizeProgramme(
  programme: WorkoutProgramme,
  locked: boolean
): ProgrammeSummary {
  const phaseSet = Array.from(new Set(programme.exercises.map(e => e.phase)));
  return {
    id: programme.id,
    category: programme.category,
    title: programme.title,
    subtitle: programme.subtitle,
    description: programme.description,
    requiredTier: programme.requiredTier,
    durationMinutes: programme.durationMinutes,
    frequencyLabel: programme.frequencyLabel,
    equipment: programme.equipment,
    exerciseCount: programme.exercises.length,
    phases: phaseSet,
    locked,
  };
}

export function getDefaultProgramme(): WorkoutProgramme {
  return WORKOUT_PROGRAMMES[0];
}
