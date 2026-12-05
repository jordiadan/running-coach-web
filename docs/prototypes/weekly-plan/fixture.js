// Existing illustrative sessions from src/pages/landing-sample-week.ts.
// The portal contract supplies instructions as text, so the landing-only intervals are omitted.
const sessions = [
  {
    "day": "MON",
    "modality": "RUN",
    "type": "EASY",
    "title": "Easy aerobic run",
    "placementReason": "Easy miles before Wednesday’s speed work.",
    "durationMinutes": 42,
    "intensityCategory": "LOW",
    "completed": true,
    "completionSource": "SYNCED_ACTIVITY",
    "instructions": "Run 42 minutes at an easy, conversational effort.",
    "syncedActivity": {
      "activityId": "sample-easy-run",
      "provider": "STRAVA",
      "durationMinutes": 43.2,
      "distanceKm": 8.4
    },
    "executionEvaluation": {
      "status": "EVALUATED",
      "score": 94,
      "durationExecution": "ON_TARGET",
      "intensityExecution": "TOO_HIGH",
      "structureExecution": "NOT_APPLICABLE"
    }
  },
  {
    "day": "TUE",
    "modality": "STRENGTH",
    "type": "STRENGTH",
    "title": "Single-leg strength",
    "placementReason": "Strength first, with no extra running mileage.",
    "durationMinutes": 30,
    "intensityCategory": "MODERATE",
    "completed": true,
    "completionSource": "MANUAL",
    "strengthFocus": [
      "Single-leg stability",
      "Calves and glutes"
    ]
  },
  {
    "day": "WED",
    "modality": "RUN",
    "type": "TEMPO",
    "title": "Threshold intervals",
    "placementReason": "The week’s faster work, ahead of Thursday’s rest.",
    "durationMinutes": 55,
    "intensityCategory": "HIGH",
    "completed": false,
    "role": "KEY",
    "instructions": "Warm up: 15 min easy.\nMain set: 4 × 6 min at threshold, with 90 sec easy between reps.\nCool down: jog easy to 55 min total."
  },
  {
    "day": "THU",
    "modality": "REST",
    "type": "REST",
    "title": "Rest day",
    "placementReason": "Recovery after Wednesday’s intervals.",
    "durationMinutes": 0,
    "intensityCategory": "REST",
    "notes": "Take the day off running. An easy walk is fine if your legs feel good."
  },
  {
    "day": "FRI",
    "modality": "RUN",
    "type": "EASY",
    "title": "Easy run + strides",
    "placementReason": "Short strides between the two key runs.",
    "durationMinutes": 35,
    "intensityCategory": "LOW",
    "completed": false,
    "instructions": "Run easy for 25 min. Finish with 4 × 20 sec relaxed strides, walking back between each. Jog easy to 35 min total."
  },
  {
    "day": "SAT",
    "modality": "MOBILITY",
    "type": "MOBILITY",
    "title": "Hips and ankles",
    "placementReason": "Light movement before the long run.",
    "durationMinutes": 25,
    "intensityCategory": "LOW",
    "completed": false,
    "notes": "Move through ankle rocks, hip switches and calf raises at an easy effort."
  },
  {
    "day": "SUN",
    "modality": "RUN",
    "type": "LONG_RUN",
    "title": "Long aerobic run",
    "durationMinutes": 85,
    "intensityCategory": "MODERATE",
    "completed": false,
    "role": "KEY",
    "instructions": "Run 85 min at a steady, conversational effort. Start easy and keep the effort even on hills.",
    "placementReason": "The longest run falls on the weekend."
  }
];
