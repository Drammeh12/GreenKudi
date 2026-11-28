# Recorded voices

Recordings of the GreenKudi messages, made by our own people in each language, so every
officer's phone plays the same words. Record them on the **Our voices** page, download
them, put the files here and list them in `manifest.json`:

```json
{
  "yo": {
    "consent_intro": { "file": "yo/consent_intro.m4a", "speaker": "Tajudeen Rilwan", "version": 1 },
    "consent_a": { "file": "yo/consent_a.m4a", "speaker": "Tajudeen Rilwan", "version": 1 }
  }
}
```

Languages: `en`, `pcm` (Pidgin), `yo`, `ig`, `ha`. Messages: `consent_intro`, `consent_a`,
`consent_b`, `thanks`, and one per question: `q_account`, `q_phone`, `q_records`, `q_invested`,
`q_years`, `q_saves`, `q_registered`, `q_energy`, `q_tracks`, `q_waste`, `q_reuse`, `q_generator`.
