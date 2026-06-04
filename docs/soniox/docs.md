# Supported languages
URL: /stt/concepts/supported-languages

List of supported languages by Soniox Speech-to-Text AI.

## Overview

Soniox Speech-to-Text AI supports **transcription and translation in 60+ languages** with world-leading accuracy — all powered by a **single, unified AI model.**

* **Transcription** → Available in every supported language.
* **Translation** → Works between any pair of supported languages.

All languages are available in both:

* **Real-time API** → Stream live audio with transcription + translation.
* **Async API** → Transcribe recorded files at scale.

To programmatically retrieve the full list of supported languages, use the [Get models](/stt/api-reference/models/get_models) endpoint.

For detailed accuracy comparisons, see our [Benchmark Report](https://soniox.com/media/SonioxSTTBenchmarks2025.pdf).

***

## Supported languages

| Language    | ISO Code |
| ----------- | -------- |
| Afrikaans   | af       |
| Albanian    | sq       |
| Arabic      | ar       |
| Azerbaijani | az       |
| Basque      | eu       |
| Belarusian  | be       |
| Bengali     | bn       |
| Bosnian     | bs       |
| Bulgarian   | bg       |
| Catalan     | ca       |
| Chinese     | zh       |
| Croatian    | hr       |
| Czech       | cs       |
| Danish      | da       |
| Dutch       | nl       |
| English     | en       |
| Estonian    | et       |
| Finnish     | fi       |
| French      | fr       |
| Galician    | gl       |
| German      | de       |
| Greek       | el       |
| Gujarati    | gu       |
| Hebrew      | he       |
| Hindi       | hi       |
| Hungarian   | hu       |
| Indonesian  | id       |
| Italian     | it       |
| Japanese    | ja       |
| Kannada     | kn       |
| Kazakh      | kk       |
| Korean      | ko       |
| Latvian     | lv       |
| Lithuanian  | lt       |
| Macedonian  | mk       |
| Malay       | ms       |
| Malayalam   | ml       |
| Marathi     | mr       |
| Norwegian   | no       |
| Persian     | fa       |
| Polish      | pl       |
| Portuguese  | pt       |
| Punjabi     | pa       |
| Romanian    | ro       |
| Russian     | ru       |
| Serbian     | sr       |
| Slovak      | sk       |
| Slovenian   | sl       |
| Spanish     | es       |
| Swahili     | sw       |
| Swedish     | sv       |
| Tagalog     | tl       |
| Tamil       | ta       |
| Telugu      | te       |
| Thai        | th       |
| Turkish     | tr       |
| Ukrainian   | uk       |
| Urdu        | ur       |
| Vietnamese  | vi       |
| Welsh       | cy       |


# Language hints
URL: /stt/concepts/language-hints

Learn about supported languages and how to specify language hints.

## Overview

Soniox Speech-to-Text AI is a powerful, multilingual model that transcribes
speech in **60+ languages** with world-leading accuracy.

By default, you don’t need to pre-select a language — the model automatically
detects and transcribes any supported language. It also handles **multilingual
speech seamlessly,** even when multiple languages are mixed within a single
sentence or conversation.

When you already know which languages are most likely to appear in your audio,
you **should provide language hints** to guide the model. This **improves accuracy** by
biasing recognition toward the specified languages, while still allowing other
languages to be detected if present.

***

## How language hints work

* Use the `language_hints` parameter to provide a list of expected **ISO language codes** (e.g., `en` for English, `es` for Spanish).
* Language hints **do not restrict** recognition to those languages — they only **bias** the model toward them.

**Example: Hinting English and Spanish**

```json
{
  "language_hints": ["en", "es"]
}
```

This biases transcription toward **English** and **Spanish,** while still allowing other languages to be detected if spoken.

***

## When to use language hints

Provide `language_hints` when:

* You know or expect certain languages in the audio.
* You want to improve accuracy for specific languages.
* Audio includes **uncommon** or **similar-sounding** languages.
* You’re transcribing content for a **specific audience or market.**

***

## Supported languages

See the list of [supported languages](/stt/concepts/supported-languages) and their ISO codes.

# Language restrictions
URL: /stt/concepts/language-restrictions

Understand how to restrict the model to avoid accidental transcription in unwanted languages

## Overview

Soniox Speech-to-Text AI supports **restricting recognition to specific languages**. This is useful when your application expects speech in a known language and you want to **avoid accidental transcription in other languages**, especially in cases of heavy accents or ambiguous pronunciation.

Language restriction is **best-effort, not a hard guarantee**. While the model is strongly biased toward the specified languages, it may still occasionally output another language in rare edge cases. In practice, this happens very infrequently when configured correctly.

***

## How language restrictions work

Language restriction is enabled using two parameters:

* `language_hints`<br />
  A list of expected spoken languages, provided as ISO language codes (e.g. `en` for English, `es` for Spanish).
* `language_hints_strict`<br />
  A boolean flag that enables language restriction based on the provided hints.

When `language_hints_strict` is set to `true`, the model will strongly prefer producing output **only in the specified languages**.

<Callout type="warn">
  Best results are achieved when specifying a single language.
</Callout>

***

## Recommended usage

### ✅ Use a single language whenever possible

Language restriction is most robust when **only one language** is provided. This is strongly recommended for production use.

For example, restricting to English only:

```json
{
  "language_hints": ["en"],
  "language_hints_strict": true
}
```

### ⚠️ Multiple languages reduce robustness

You may specify multiple languages, but accuracy can degrade when language identification becomes ambiguous, especially with heavy accents or acoustically similar languages.

Example (English + Spanish):

```json
{
  "language_hints": ["en", "es"],
  "language_hints_strict": true
}
```

In difficult cases (e.g. heavily accented English spoken by a Hindi speaker), the model may still choose the “wrong” language and transcribe using the wrong script. This is why **single-language restriction is strongly recommended** when correctness is critical.

***

## When to use language restrictions

Use language restriction when:

* Your application expects **only one known language**
* You want to **avoid transliteration into the wrong alphabet**
* You want **higher accuracy** than using `language_hints` alone
* You are processing speech with **strong accents**

Language restriction provides a stronger signal than language hints without restriction.

***

## Language identification behavior

Automatic language identification is still technically active when language restriction is enabled. However:

**Language restriction is intended for cases where the spoken language is already known.**

If you need full automatic language detection across many languages, do not enable strict language restriction.

***

## Supported languages

See the full list of supported languages and their ISO codes in the [supported languages](/stt/concepts/supported-languages) section.

***

## Supported models

Language restriction is supported on:

* `stt-rt-v4`
* `stt-rt-v3`
* `stt-async-v4`

# Language identification
URL: /stt/concepts/language-identification

Learn how to identify one or more spoken languages within an audio.

## Overview

Soniox Speech-to-Text AI can **automatically identify spoken languages** within an
audio stream — whether the speech is entirely in one language or mixes multiple
languages. This lets you handle **real-world multilingual conversations** naturally
and accurately, without requiring users to specify languages in advance.

***

## How it works

Language identification in Soniox is performed **at the token level.** Each token
in the transcript is tagged with a language code. However, the model is trained
to maintain **sentence-level coherence,** not just word-level decisions.

***

### Examples

**Example 1: embedded foreign word**

```json
[en] Hello, my dear amigo, how are you doing?
```

All tokens are labeled as English (`en`), even though “amigo” is Spanish.

**Example 2: distinct sentences in multiple languages**

```json
[en] How are you?
[de] Guten Morgen!
[es] Cómo está everyone?
[en] Great! Let’s begin with the agenda.
```

Here, language tags align with sentence boundaries, making the transcript easier to read and interpret in multilingual conversations.

***

## Enabling language identification

Enable automatic language identification by setting the flag in your request:

```json
{
  "enable_language_identification": true
}
```

***

## Output format

When enabled, each token includes a language field alongside the text:

```json
{"text": "How",     "language": "en"}
{"text": " are",    "language": "en"}
{"text": " you",    "language": "en"}
{"text": "?",       "language": "en"}
{"text": "Gu",      "language": "de"}
{"text": "ten",     "language": "de"}
{"text": " Morgen", "language": "de"}
{"text": "!",       "language": "de"}
{"text": "Cómo",    "language": "es"}
{"text": " está",   "language": "es"}
{"text": " every",  "language": "es"}
{"text": "one",     "language": "es"}
{"text": "?",       "language": "es"}
```

***

## Language hints

Use [Language hints](/stt/concepts/language-hints) whenever possible to improve the accuracy of language identification.

***

## Real-time considerations

Language identification in **real-time** is more challenging due to
low-latency constraints. The model has less context available, which may cause:

* Temporary misclassification of language.
* Language tags being **revised** as more speech context arrives.

Despite this, Soniox provides highly reliable detection of language switches in real-time.

***

## Supported languages

Language identification is available for all [supported languages](/stt/concepts/supported-languages).

# Speaker diarization
URL: /stt/concepts/speaker-diarization

Learn how to separate speakers in both real-time and asynchronous processing.

## Overview

Soniox Speech-to-Text AI supports **speaker diarization** — the ability to
automatically detect and separate speakers in an audio stream. This allows you
to generate **speaker-labeled transcripts** for conversations, meetings, interviews,
podcasts, and other multi-speaker scenarios — without any manual labeling or
extra metadata.

***

## What is speaker diarization?

Speaker diarization answers the question: **Who spoke when?**

When enabled, Soniox automatically detects speaker changes and assigns each
spoken segment to a speaker label (e.g., `Speaker 1`, `Speaker 2`). This lets you
structure transcripts into clear, speaker-attributed sections.

### Example

Input audio:

```text
How are you? I am fantastic. What about you? Feeling great today. Hey everyone!
```

Output with diarization enabled:

```text
Speaker 1: How are you?
Speaker 2: I am fantastic. What about you?
Speaker 1: Feeling great today.
Speaker 3: Hey everyone!
```

***

## How to enable speaker diarization

Enable diarization by setting this parameter in your API request:

```json
{
  "enable_speaker_diarization": true
}
```

***

## Output format

When speaker diarization is enabled, each token includes a `speaker` field:

```json
{"text": "How",    "speaker": "1"}
{"text": " are",   "speaker": "1"}
{"text": " you",   "speaker": "1"}
{"text": "?",      "speaker": "1"}
{"text": "I",      "speaker": "2"}
{"text": " am",    "speaker": "2"}
{"text": " fan",   "speaker": "2"}
{"text": "tastic", "speaker": "2"}
{"text": ".",      "speaker": "2"}
```

You can group tokens by speaker in your application to create readable segments, or display speaker labels directly in your UI.

***

## Real-time considerations

Real-time speaker diarization is more challenging due to low-latency constraints. You may observe:

* Higher speaker attribution errors compared to async mode.
* Temporary speaker switches that stabilize as more context is available.

Even with these limitations, real-time diarization is valuable for
**live meetings, conferences, customer support calls, and conversational AI
interfaces.**

***

## Number of supported speakers

* Up to **15 different speakers** are supported per transcription session.
* Accuracy may decrease when many speakers have **similar voice characteristics.**

***

## Best practice

For the most accurate and reliable speaker separation, use **asynchronous
transcription** — it provides significantly higher diarization accuracy because
the model has access to the full audio context. Real-time diarization is best
when you need immediate speaker attribution, but expect lower accuracy due to
low-latency constraints.

***

## Supported languages

Speaker diarization is available for all [supported languages](/stt/concepts/supported-languages).

# Context
URL: /stt/concepts/context

Learn how to use custom context to enhance trancription accuracy.

## Overview

Soniox Speech-to-Text AI lets you improve both **transcription** and
**translation** accuracy by providing **context** with each session.

Context helps the model **understand your domain**, **recognize important terms**,
and apply **custom vocabulary** and **translation preferences**.

Think of it as giving the model **your world** —
what the conversation is about, which words are important, and how certain terms should be translated.

***

## Context sections

You provide context through the `context` object that can include up to **four sections**,
each improving accuracy in different ways:

| Section             | Type                  | Description                                                    |
| ------------------- | --------------------- | -------------------------------------------------------------- |
| `general`           | array of JSON objects | Structured key-value information (domain, topic, intent, etc.) |
| `text`              | string                | Longer free-form background text or related documents          |
| `terms`             | array of strings      | Domain-specific or uncommon words                              |
| `translation_terms` | array of JSON objects | Custom translations for ambiguous terms                        |

All sections are optional — include only what's relevant for your use case.

### General

General information provides **baseline context** which guides the AI model.
It helps the model adapt its vocabulary to the correct domain, improving **transcription** and
**translation** quality and clarifying ambiguous words.

It consists of structured **key-value pairs** describing the conversation **domain**, **topic**, **intent**, and other
relevant metadata such as participant's names, organization, setting, location, etc.

#### Example

```json
{
  "context": {
    "general": [
      { "key": "domain",       "value": "Healthcare" },
      { "key": "topic",        "value": "Diabetes management consultation" },
      { "key": "doctor",       "value": "Dr. Martha Smith" },
      { "key": "patient",      "value": "Mr. David Miller" },
      { "key": "organization", "value": "St John's Hospital" }
    ]
  }
}
```

### Text

Provide longer unstructured text that expands on general information — examples include:

* History of prior interactions with a customer.
* Reference documents.
* Background summaries.
* Meeting notes.

#### Example

```json
{
  "context": {
    "text": "The customer, Maria Lopez, contacted BrightWay Insurance to update
    her auto policy after purchasing a new vehicle. Agent Daniel Kim reviewed the
    changes, explained the premium adjustment, and offered a bundling discount.
    Maria agreed to update the policy and scheduled a follow-up to consider
    additional options."
  }
}
```

### Transcription terms

Improve transcription accuracy of important or uncommon words and phrases
that you expect in the audio — such as:

* Domain or industry-specific terminology.
* Brand or product names.
* Rare, uncommon, or invented words.

#### Example

```json
{
  "context": {
    "terms": [
      "Celebrex", 
      "Zyrtec", 
      "Xanax",
      "Prilosec", 
      "Amoxicillin Clavulanate Potassium"
    ]
  }
}
```

### Translation terms

Control how specific words or phrases are translated — useful for:

* Technical terminology.
* Entity names.
* Words with ambiguous domain-specific translations.
* Idioms and figurative speech with non-literal meaning.

#### Example for English → Spanish translation

```json
{
  "context": {
    "translation_terms": [
      { "source": "Mr. Smith", "target": "Sr. Smith" },
      { "source": "MRI",       "target": "RM" },
      { "source": "St John's", "target": "St John's" },
      { "source": "stroke",    "target": "ictus" }
    ]
  }
}
```

***

## Tips

* Start with `general` context to provide broad information about the audio, such as **domain**, **topic**, or **setting**.
  This helps the model understand what the audio is about, without needing prior knowledge of exact words or phrases.
* Key-value pairs in `general` can be arbitrary, but keep them relatively short — ideally **10 or fewer**.
* If specific words or names are important, add them to `terms`.
  This ensures consistent spelling and casing for difficult entities.
* Use `text` context only for large supporting documents. It is less influential than `general` or `terms`.
* `translation_terms` are only valuable for translation, otherwise use `terms`.
* If you want translated names or brands unchanged, specify them like `"St John's"` → `"St John's"`.

#### Example: Restaurant takeaway order

```json
{
  "context": {
    "general": [
      { "key": "restaurant", "value": "Spice India" },
      { "key": "location",   "value": "London, UK" },
      { "key": "setting",    "value": "Phone ordering" },
      { "key": "topic",      "value": "Customer placing a takeaway order" }
    ],
    "terms": [
      "butter chicken",
      "paneer tikka",
      "naan",
      "biryani",
      "tandoori chicken",
      "masala dosa",
      "samosa",
      "mango lassi"
    ],
    "text": "Spice India is a casual Indian restaurant serving 
      a variety of traditional and popular dishes from across India. 
      Customers can order flavorful curries, grilled specialties, 
      rice dishes, and vegetarian options. 
      The restaurant offers takeaway and delivery services. 
      Customers typically call to ask about menu options, 
      portion sizes, dietary preferences, or popular dishes. 
      Conversations often focus on ordering food efficiently 
      and clarifying customer choices."
  }
}
```

***

## Experimental features

* **Improving language detection:** The primary method for ensuring consistent single language output are
  [language restrictions](/stt/concepts/language-restrictions). In rare cases, when the model still transcribes
  in the wrong language, `general` context can help by including **language** and **instructions** keys or
  adding `terms` in the correct language.

#### Example for English language

```json
{
  "context": {
    "general": [
      { 
        "key": "language", 
        "value": "English" 
      },
      { 
        "key": "instructions", 
        "value": "Conversation is in English. Output transcription only in English language." 
      }
    ],
    "terms": [
      "concurrency", 
      "polymorphism", 
      "serialization",
      "idempotency"
    ]
  }
}
```

* **Improving speaker diarization:** Providing speaker information in `general` context can help
  the model more reliably separate voices.

#### Example

```json
{
  "context": {
    "general": [
      { "key": "setting",  "value": "Talk show interview" },
      { "key": "topic",    "value": "How AI is transforming the modern business landscape" },
      { "key": "speakers", "value": "2 speakers (1 male host, 1 female guest)" }
    ]
  }
}
```

***

## Context size limit

* Maximum **8,000 tokens** (\~10,000 characters).
* Supports large blocks of text: glossaries, scripts, domain summaries.
* If you exceed the limit, the API will return an error → trim or summarize first.

# Timestamps
URL: /stt/concepts/timestamps

Learn how to use timestamps and understand their granularity.

## Overview

Soniox Speech-to-Text AI provides **precise timestamps** for every recognized token (word or sub-word).
Timestamps let you align transcriptions with audio, so you know exactly when each word was spoken.

**Timestamps are always included** by default — no extra configuration needed.

***

## Output format

Each token in the response includes:

* `text` → The recognized token.
* `start_ms` → Token start time (in milliseconds).
* `end_ms` → Token end time (in milliseconds).

***

## Example response

In this example, the word **“Beautiful”** is split into three tokens, each with its own timestamp range:

```json
{
  "tokens": [
    {"text": "Beau", "start_ms": 300, "end_ms": 420},
    {"text": "ti",   "start_ms": 420, "end_ms": 540},
    {"text": "ful",  "start_ms": 540, "end_ms": 780}
  ]
}
```
# Confidence scores
URL: /stt/concepts/confidence-scores

Learn how to use confidence score of recognized tokens.

## Overview

Soniox Speech-to-Text AI provides a **confidence score** for every recognized token (word or sub-word) in the transcript.
The confidence score represents the model’s estimate of how likely the token was recognized correctly.

Confidence values are floating-point numbers between **0.0** and **1.0**:

* **1.0** → very high confidence.
* **0.0** → very low confidence.

Low confidence values typically occur when recognition is uncertain due to factors like background noise, heavy accents, unclear speech, or uncommon vocabulary.

You can use confidence scores to:

* Assess overall transcription quality.
* Flag or highlight uncertain words in a transcript.
* Trigger post-processing, e.g., request user confirmation or re-check with additional context.

**Confidence scores are always included** by default — no extra configuration needed.

***

## Output format

Each token in the API response includes:

* `text` → the recognized token.
* `confidence` → the confidence score for that token.

***

## Example response

In this example, the word **“Beautiful”** is split into three tokens, each with its own confidence score:

```json
{
  "tokens": [
    {"text": "Beau", "confidence": 0.82},
    {"text": "ti",   "confidence": 0.87},
    {"text": "ful",  "confidence": 0.98}
  ]
}
```
