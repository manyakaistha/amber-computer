# Conversation reference dossier

Patterns were inspected at pinned revisions; this is a design and behavior reference, not a source-code transplant.

| Source | Inspected revision | Useful pattern |
| --- | --- | --- |
| [T3 Code](https://github.com/pingdotgg/t3code/tree/27149b5a9abd909dea04c92ecd489a19ba80da72) — MIT | `27149b5a9abd909dea04c92ecd489a19ba80da72` | Distinct conversation, work and approval objects; request-bound actions; explicit recording lifecycle |
| [LearnHarness](https://github.com/amosblomqvist/learnharness/tree/a762701dd24deeda3e0ddafadbd662459505ff90) — AGPL-3.0 | `a762701dd24deeda3e0ddafadbd662459505ff90` | Collapsed work detail, source-attached side conversations, deliberate dictation stop/cancel/finalization |

T3 paths: [`ThreadTimeline.tsx`](https://github.com/pingdotgg/t3code/blob/27149b5a9abd909dea04c92ecd489a19ba80da72/apps/web/src/components/chat/ThreadTimeline.tsx), [`ComposerPendingApprovalActions.tsx`](https://github.com/pingdotgg/t3code/blob/27149b5a9abd909dea04c92ecd489a19ba80da72/apps/web/src/components/chat/ComposerPendingApprovalActions.tsx), [`useTextFieldSpeech.tsx`](https://github.com/pingdotgg/t3code/blob/27149b5a9abd909dea04c92ecd489a19ba80da72/apps/web/src/speech/useTextFieldSpeech.tsx).

LearnHarness paths: [`tool-call-card.tsx`](https://github.com/amosblomqvist/learnharness/blob/a762701dd24deeda3e0ddafadbd662459505ff90/components/artifacts/tool-call-card.tsx), [`side-thread.tsx`](https://github.com/amosblomqvist/learnharness/blob/a762701dd24deeda3e0ddafadbd662459505ff90/components/side-thread.tsx), [`dictation.tsx`](https://github.com/amosblomqvist/learnharness/blob/a762701dd24deeda3e0ddafadbd662459505ff90/components/dictation.tsx), [`architecture.md`](https://github.com/amosblomqvist/learnharness/blob/a762701dd24deeda3e0ddafadbd662459505ff90/docs/architecture.md). Only interaction observations were adopted; no AGPL implementation was copied. The user's [LearnHarness fork](https://github.com/manyakaistha/learnharnessSubs/tree/eaa36fcbd2100c523c7ab03c380f46c7bfbac6ec) was identified but is not claimed as independently audited.

“T3 Core” was interpreted as the named T3 Code application/repository. The microphone-reactive bead is Amber's own implementation; it is not a verified feature borrowed from either repository.

Protocol references: [Grok speech-to-text](https://docs.grok.com/developers/model-capabilities/audio/speech-to-text) for xAI's `/v1/stt` multipart contract and formatted transcription; [Groq speech-to-text](https://console.groq.com/docs/speech-to-text) for its OpenAI-compatible audio endpoint; [faster-whisper](https://github.com/SYSTRAN/faster-whisper) for optional local ASR. Live hosted API behavior remains untested without credentials.

The actual local speech fixture is [OpenAI Whisper's JFK audio](https://github.com/openai/whisper/blob/main/tests/jfk.flac), converted to mono PCM WAV with ffmpeg. It is used to prove capture/transcription wiring, not to measure recognition quality or compare services. The app's generated summaries and business actions are grounded in the repository's explicitly synthetic Alpha demo data.
